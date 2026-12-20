import { z } from 'zod';
import { gifts, giftCategories, effectiveGift, effectiveGifts, giftConfig, defaultGiftConfig } from './gifts.js';
type Row = Record<string, any>;
export function registerGiftFeatures(ctx: Row) {
  const { route, state, save, uid, now, fail, user, publicUser, room, member, mod, notify, io, emitRoom, admin, audit } = ctx;
  const inventory = (u: Row) => (u.giftInventory || []).map((item: Row) => ({ ...item, gift: effectiveGift(state, item.giftId), expired: Date.parse(item.expiresAt) <= Date.now() }));
  route('get', '/rooms/:id/live-data', (req: any, u: Row) => {
    const r = room(req.params.id); member(r, u);
    const localDay = (date: string) => new Date(date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const today = localDay(now()); const ledger = state.ledger.filter((t: Row) => t.type === 'gift' && t.roomId === r.id && localDay(t.createdAt) === today);
    return { receivedToday: ledger.filter((t: Row) => t.recipientId === u.id).reduce((s: number, t: Row) => s + t.amount, 0), sentToday: ledger.filter((t: Row) => t.fromId === u.id).reduce((s: number, t: Row) => s + t.amount, 0), members: r.members.length, seats: r.seats.length, occupiedSeats: r.seats.filter((s: Row) => s.userId).length };
  });
  route('get', '/gifts/catalog', () => {
    const config = giftConfig(state); const gif = effectiveGift(state, 'giphy-gif')!;
    return { categories: giftCategories, gifts: effectiveGifts(state).filter(g => !g.disabled), broadcastThreshold: 60000, bigEffectAt: config.bigEffectAt, freeGiftId: config.freeGiftId,
      gif: { enabled: !gif.disabled && !!process.env.GIPHY_API_KEY, cost: gif.cost }, pricing: 'test-coins', artwork: 'Original animated artwork; not the source application assets', files: 'Each gift lists anim (panel and flight) and bigAnim (full-screen alpha MP4). Download once and cache by version.' };
  }, false);
  // The GIPHY key is a client key (the Android SDK talks to GIPHY directly); it lives in the server env so it never sits in the public repo.
  route('get', '/gifts/giphy-key', () => ({ apiKey: process.env.GIPHY_API_KEY || '' }));
  // Free gift: everyone gets the same free gift on their first sign-in of the day. Unused free gifts pile up in the parcel; at the cap they are all removed.
  route('post', '/me/free-gifts/claim', (_req: any, u: Row) => {
    const config = giftConfig(state); const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const list: Row[] = u.giftInventory ??= [];
    let item = list.find(i => i.free);
    if (u.freeGiftDay === today) return { granted: 0, quantity: item?.quantity || 0, reset: false, giftId: item?.giftId || config.freeGiftId, cap: config.freeCap };
    u.freeGiftDay = today;
    if (!item) { item = { id: uid(), giftId: config.freeGiftId, quantity: 0, free: true, expiresAt: new Date(Date.now() + 3650 * 86400000).toISOString() }; list.push(item); }
    item.giftId = config.freeGiftId; item.quantity += config.freeDaily;
    const reset = config.freeCap > 0 && item.quantity >= config.freeCap;
    if (reset) item.quantity = 0;
    save(); return { granted: reset ? 0 : config.freeDaily, quantity: item.quantity, reset, giftId: item.giftId, cap: config.freeCap };
  });
  route('get', '/admin/gift-settings', (_req: any, u: Row) => { admin(u); return { config: giftConfig(state), defaults: defaultGiftConfig, gifts: effectiveGifts(state), gif: effectiveGift(state, 'giphy-gif'), giphyConfigured: !!process.env.GIPHY_API_KEY, effects: state.giftEffects || {} }; });
  route('put', '/admin/gift-settings', (req: any, u: Row) => {
    admin(u);
    const b = z.object({ freeGiftId: z.string().refine(id => gifts.some(g => g.id === id), 'Unknown gift'), freeDaily: z.number().int().min(0).max(1000), freeCap: z.number().int().min(0).max(100000), defaultDays: z.number().int().min(0).max(3650), gifCost: z.number().int().min(1).max(10000000), gifEnabled: z.boolean(), bigEffectAt: z.number().int().min(1).max(100000000) }).partial().parse(req.body);
    state.giftConfig = { ...giftConfig(state), ...b }; audit(u, 'gifts.settings', 'gift-settings', 'config', b); save(); return giftConfig(state);
  });
  route('put', '/admin/gifts/:id', (req: any, u: Row) => {
    admin(u); const id = String(req.params.id);
    if (!gifts.some(g => g.id === id)) fail(404, 'NOT_FOUND', 'Gift not found');
    const b = z.object({ cost: z.number().int().min(0).max(100000000).nullable(), days: z.number().int().min(0).max(3650).nullable(), disabled: z.boolean() }).partial().parse(req.body);
    const o = { ...(state.giftOverrides ??= {})[id] };
    for (const [k, v] of Object.entries(b)) { if (v === null) delete o[k]; else o[k] = v; }
    state.giftOverrides[id] = o; audit(u, 'gifts.update', 'gift', id, b); save(); return effectiveGift(state, id);
  });
  route('get', '/me/gift-inventory', (_req: any, u: Row) => inventory(u));
  route('post', '/me/gift-inventory/demo', (_req: any, u: Row) => {
    if (!ctx.demo || !u.demo) fail(403, 'DEMO_DISABLED', 'Sample parcels require a demo account');
    if (u.demoParcelClaimed) fail(409, 'ALREADY_CLAIMED', 'Sample parcel already claimed');
    u.demoParcelClaimed = true;
    (u.giftInventory ??= []).push({ id: uid(), giftId: 'like', quantity: 5, expiresAt: new Date(Date.now() + 30 * 86400000).toISOString() });
    save(); return inventory(u);
  });
  route('get', '/me/custom-gifts', (_req: any, u: Row) => u.customGifts || []);
  route('post', '/me/custom-gifts', (req: any, u: Row) => {
    const b = z.object({ giftId: z.string(), label: z.string().trim().min(1).max(24), message: z.string().trim().max(80), color: z.enum(['gold', 'pink', 'blue', 'purple']) }).parse(req.body);
    const g = gifts.find(g => g.id === b.giftId);
    if (!g?.customizable) fail(400, 'NOT_CUSTOMIZABLE', 'Choose an Ultra Star or Fame gift');
    const list: Row[] = u.customGifts ??= []; const existing = list.find(g => g.giftId === b.giftId);
    const result = { id: existing?.id || uid(), ...b, updatedAt: now() };
    if (existing) Object.assign(existing, result); else list.push(result);
    save(); return result;
  });
  // Gift wall: every catalog gift, lit up once this person has received (or sent) it.
  route('get', '/users/:id/gift-wall', (req: any) => {
    const target = user(req.params.id);
    const ledger = state.ledger.filter((t: Row) => t.type === 'gift' && t.giftId !== 'giphy-gif');
    const got = new Map<string, number>(); const sent = new Map<string, number>(); let receivedValue = 0; let sentValue = 0;
    for (const t of ledger) {
      if (t.recipientId === target.id) { got.set(t.giftId, (got.get(t.giftId) || 0) + (t.quantity || 1)); receivedValue += t.amount || 0; }
      if (t.fromId === target.id) { sent.set(t.giftId, (sent.get(t.giftId) || 0) + (t.quantity || 1)); sentValue += t.amount || 0; }
    }
    const tier = (g: Row) => g.category === 'Privilege' ? 'VIP' : g.category === 'Ultra Star' || g.category === 'Fame' ? 'SVIP' : '';
    const wall = effectiveGifts(state).filter(g => g.category !== 'Parcel').map(g => ({ ...g, tier: tier(g), available: !g.disabled, received: got.get(g.id) || 0, sent: sent.get(g.id) || 0 }));
    const totals = new Map<string, number>(); for (const t of ledger) totals.set(t.recipientId, (totals.get(t.recipientId) || 0) + (t.amount || 0));
    const rank = receivedValue > 0 ? [...totals.values()].filter(v => v > receivedValue).length + 1 : null;
    return { user: publicUser(target), total: receivedValue, receivedValue, sentValue, rank, totalGifts: wall.length,
      litReceived: wall.filter(g => g.received > 0).length, litSent: wall.filter(g => g.sent > 0).length,
      wall, gifts: effectiveGifts(state).map(g => ({ ...g, tier: tier(g), received: got.get(g.id) || 0 })).filter(g => g.received > 0) };
  });
  // Who sent this person a given gift the most (the per-gift ranking on the gift wall).
  route('get', '/users/:id/gift-wall/:giftId', (req: any) => {
    const target = user(req.params.id); const giftId = String(req.params.giftId);
    const by = new Map<string, number>();
    for (const t of state.ledger) if (t.type === 'gift' && t.recipientId === target.id && t.giftId === giftId) by.set(t.fromId, (by.get(t.fromId) || 0) + (t.quantity || 1));
    return [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).flatMap(([id, quantity]) => { const u = state.users.find((x: Row) => x.id === id); return u && !u.deleted ? [{ user: publicUser(u), quantity }] : []; });
  });
  route('get', '/wallet/recharge', (_req: any, u: Row) => ({ available: false, demo: !!ctx.demo, region: u.country || 'IN', message: 'Real recharge is not configured. No payment has been taken.', agreement: 'Demo coins have no monetary value.' }));
  route('post', '/rooms/:id/seats/:index/invite', (req: any, u: Row) => {
    const r = room(req.params.id); mod(r, u);
    const index = z.coerce.number().int().min(0).max(r.seats.length - 1).parse(req.params.index);
    const { userId } = z.object({ userId: z.string() }).parse(req.body); const target = user(userId); member(r, target);
    // Point 39: the host or an admin can invite someone even to a locked seat; the invite opens that seat for that person only.
    if (r.seats[index].userId) fail(409, 'SEAT_UNAVAILABLE', 'Someone is already on this seat');
    if (index === 0 && target.id !== r.ownerId && !(r.admins || []).includes(target.id)) fail(403, 'HOST_SEAT', 'The first seat is for the host and room admins');
    const invite = { roomId: r.id, index, from: publicUser(u), expiresAt: new Date(Date.now() + 60000).toISOString() };
    (r.seatInvites ??= {})[userId] = invite;
    notify(userId, 'seat-invite', u.id, `${u.name} invited you to seat ${index + 1} in ${r.title}`);
    save(); io.to('user:' + userId).emit('room:seat-invite', invite); return invite;
  });
}
