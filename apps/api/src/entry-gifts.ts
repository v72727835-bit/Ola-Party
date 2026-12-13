import { z } from 'zod';
import { effectiveGift, effectiveGifts } from './gifts.js';
type Row = Record<string, any>;

/** Royal rides: entry-only items with their own full-screen cinematic (not sendable as normal gifts). */
export const RIDES: Row[] = [
  { id: 'ride-royal-rath', name: 'Royal Rath', cost: 4999, ride: true, category: 'Royal Ride', minLevel: 1 },
  { id: 'ride-dragon-rider', name: 'Dragon Rider', cost: 6999, ride: true, category: 'Royal Ride', minLevel: 1 },
  { id: 'ride-black-gold', name: 'Black Gold Supercar', cost: 5999, ride: true, category: 'Royal Ride', minLevel: 1 },
];
/** A gift or ride usable as an entry gift, by id. */
export const entryItem = (state: Row, id: string): Row | undefined => RIDES.find(x => x.id === id) || effectiveGift(state, id);

/**
 * Entry gifts: a user buys any catalog gift as a room-entry effect (paying the gift's coin price per piece).
 * The equipped one plays as a full-screen 3D showcase whenever they enter a room. Pieces are never used up by
 * entering; the owner can hand any number of the pieces they own to someone else from inside a room.
 */
export function registerEntryGifts(ctx: Row) {
  const { route, state, save, uid, now, fail, user, publicUser, room, member, notify, io, blocked } = ctx;
  const usable = (g: Row | undefined) => !!g && !g.disabled && !g.giphy && g.category !== 'Parcel';
  const owned = (u: Row): Record<string, number> => (u.entryGifts ??= {});
  const view = (u: Row) => {
    const list = owned(u); const equipped = u.equipped?.entryGift && list[u.equipped.entryGift] > 0 ? u.equipped.entryGift : null;
    return { coins: u.coins, equipped, items: Object.entries(list).filter(([, n]) => n > 0).map(([giftId, quantity]) => ({ giftId, quantity, equipped: giftId === equipped, gift: entryItem(state, giftId) })).filter(i => i.gift) };
  };
  const wallet = (u: Row) => io.to('user:' + u.id).emit('wallet:updated', { coins: u.coins, diamonds: u.diamonds });

  route('get', '/entry-gifts/shop', () => ({ rides: RIDES, gifts: effectiveGifts(state).filter(usable), pricing: 'test-coins' }));
  route('get', '/me/entry-gifts', (_req: any, u: Row) => view(u));

  route('post', '/entry-gifts/buy', (req: any, u: Row) => {
    const b = z.object({ giftId: z.string(), quantity: z.number().int().min(1).max(999).default(1) }).parse(req.body ?? {});
    const g = entryItem(state, b.giftId); if (!g || (!g.ride && !usable(g))) fail(404, 'NOT_FOUND', 'This entry gift is not available');
    if ((u.level || 1) < (g!.minLevel || 1)) fail(403, 'LEVEL_REQUIRED', `Reach level ${g!.minLevel} to buy this entry gift`);
    const amount = g!.cost * b.quantity; if (u.coins < amount) fail(409, 'INSUFFICIENT_COINS', 'Not enough coins');
    u.coins -= amount; const list = owned(u); list[g!.id] = (list[g!.id] || 0) + b.quantity;
    if (!u.equipped?.entryGift || !(list[u.equipped.entryGift] > 0)) u.equipped = { ...(u.equipped ?? {}), entryGift: g!.id };
    state.ledger.push({ id: uid(), fromId: u.id, type: 'entry-gift-purchase', amount, giftId: g!.id, quantity: b.quantity, createdAt: now() });
    save(); wallet(u); return view(u);
  });

  route('post', '/entry-gifts/equip', (req: any, u: Row) => {
    const b = z.object({ giftId: z.string().nullable() }).parse(req.body ?? {});
    if (b.giftId && !(owned(u)[b.giftId] > 0)) fail(403, 'NOT_OWNED', 'Buy this entry gift first');
    const e = { ...(u.equipped ?? {}) }; if (b.giftId) e.entryGift = b.giftId; else delete e.entryGift; u.equipped = e;
    save(); return view(u);
  });

  route('post', '/entry-gifts/transfer', (req: any, u: Row) => {
    const b = z.object({ recipientId: z.string(), giftId: z.string(), quantity: z.number().int().min(1).max(999), roomId: z.string().optional() }).parse(req.body ?? {});
    const to = user(b.recipientId); if (to.id === u.id || blocked(u, to)) fail(400, 'INVALID_RECIPIENT', 'This person can’t receive entry gifts');
    if (b.roomId) { const r = room(b.roomId); member(r, u); member(r, to); }
    const mine = owned(u); if ((mine[b.giftId] || 0) < b.quantity) fail(409, 'NOT_ENOUGH', `You own only ${mine[b.giftId] || 0} of this entry gift`);
    const g = entryItem(state, b.giftId) || fail(404, 'NOT_FOUND', 'Gift not found');
    mine[b.giftId] -= b.quantity; if (!mine[b.giftId]) { delete mine[b.giftId]; if (u.equipped?.entryGift === b.giftId) { const e = { ...u.equipped }; delete e.entryGift; u.equipped = e; } }
    const theirs = owned(to); theirs[b.giftId] = (theirs[b.giftId] || 0) + b.quantity;
    if (!to.equipped?.entryGift || !(theirs[to.equipped.entryGift] > 0)) to.equipped = { ...(to.equipped ?? {}), entryGift: b.giftId };
    const transaction = { id: uid(), fromId: u.id, recipientId: to.id, type: 'entry-gift-transfer', amount: 0, giftId: g.id, giftName: g.name, quantity: b.quantity, roomId: b.roomId, createdAt: now() };
    state.ledger.push(transaction); save();
    notify(to.id, 'gift', u.id, `${u.name} sent you ${b.quantity > 1 ? b.quantity + ' × ' : ''}${g.name} entry gift`);
    io.to('user:' + to.id).emit('entry-gifts:updated', view(to));
    if (b.roomId) io.to('room:' + b.roomId).emit('room:entry-gift-sent', { roomId: b.roomId, from: publicUser(u), to: publicUser(to), giftId: g.id, giftName: g.name, quantity: b.quantity });
    return { transaction, ...view(u) };
  });
}

/** The entry gift a user shows when entering a room, or null. */
export function entryGiftOf(u: Row): string | null {
  const id = u.equipped?.entryGift; return id && (u.entryGifts?.[id] || 0) > 0 ? id : null;
}
