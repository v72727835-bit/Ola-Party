// "Live Party" PDF features (points 21-37): photo likes, photo viewers, VIP ID badges, room invites,
// relations lists, voice messages, admin broadcasts, gift counters, seat-time and room-gift reports,
// phone sign-up with a generated password and Google/Facebook sign-in.
import { randomBytes, randomInt, createHash } from 'node:crypto';
import { z } from 'zod';
import { settingsOf } from './account.js';
import { ownedMedia } from './media.js';

type Row = Record<string, any>;

/** The 12 VIP ID badges: VIP 1-10 in ten colours, plus Silver and Gold. No crown, just the label and the user ID. */
export const ID_BADGES = [
  { id: 'vip-1', label: 'VIP 1', colors: ['#FF5A5F', '#D7263D'], price: 1000 },
  { id: 'vip-2', label: 'VIP 2', colors: ['#FF9F43', '#F2711C'], price: 2000 },
  { id: 'vip-3', label: 'VIP 3', colors: ['#FFD93D', '#F4B400'], price: 3000 },
  { id: 'vip-4', label: 'VIP 4', colors: ['#7BD389', '#2E9E4F'], price: 4000 },
  { id: 'vip-5', label: 'VIP 5', colors: ['#4DD4C6', '#0F9D8C'], price: 5000 },
  { id: 'vip-6', label: 'VIP 6', colors: ['#5AB2FF', '#1E6FD9'], price: 6000 },
  { id: 'vip-7', label: 'VIP 7', colors: ['#7C83FD', '#3F3DBF'], price: 7000 },
  { id: 'vip-8', label: 'VIP 8', colors: ['#B36BFF', '#7B2FF7'], price: 8000 },
  { id: 'vip-9', label: 'VIP 9', colors: ['#FF6FB5', '#E0218A'], price: 9000 },
  { id: 'vip-10', label: 'VIP 10', colors: ['#5B5F73', '#1F2233'], price: 10000 },
  { id: 'vip-silver', label: 'VIP Silver', colors: ['#F1F3F7', '#9EA6B5'], price: 15000 },
  { id: 'vip-gold', label: 'VIP Gold', colors: ['#FFE58A', '#D4A017'], price: 25000 },
] as const;

export const FIVE_HOURS = 5 * 3600 * 1000;

/** What other people see of a user's equipped ID badge. */
export function badgeOf(u: Row) {
  const id = u.idBadge; if (!id) return null;
  const own = (u.idBadges || []).find((b: Row) => b.id === id);
  if (!own || (own.expiresAt && Date.parse(own.expiresAt) <= Date.now())) return null;
  const b = ID_BADGES.find(x => x.id === id); if (!b) return null;
  return { id: b.id, label: b.label, colors: b.colors };
}

/** Opens and closes seat sessions by comparing who sits in each seat now with the open sessions. */
export function trackSeats(state: Row, r: Row, at = Date.now()) {
  const list: Row[] = (state.seatSessions ??= []);
  const seated = new Map<string, number>();
  for (const s of r.seats || []) if (s.userId) seated.set(s.userId, s.index);
  for (const s of list) if (s.roomId === r.id && !s.end && seated.get(s.userId) === undefined) s.end = at;
  for (const [userId, seat] of seated) if (!list.some(s => s.roomId === r.id && s.userId === userId && !s.end)) list.push({ id: randomBytes(8).toString('hex'), roomId: r.id, userId, seat, start: at, end: null });
  if (list.length > 20000) list.splice(0, list.length - 20000);
}

/** Per user and room: total seat time, longest unbroken stretch, the breaks between stretches, and whether 5 hours in a row was reached. */
export function seatReport(sessions: Row[], at = Date.now()) {
  const groups = new Map<string, Row[]>();
  for (const s of sessions) { const k = s.userId + '|' + s.roomId; (groups.get(k) || groups.set(k, []).get(k)!).push(s); }
  return [...groups.values()].map(list => {
    list.sort((a, b) => a.start - b.start);
    // Merge stretches with less than a minute between them (seat swaps, reconnects).
    const runs: { start: number; end: number }[] = [];
    for (const s of list) { const end = s.end || at; const last = runs.at(-1); if (last && s.start - last.end < 60000) last.end = Math.max(last.end, end); else runs.push({ start: s.start, end }); }
    const totalMs = runs.reduce((n, r) => n + r.end - r.start, 0);
    const longestMs = Math.max(0, ...runs.map(r => r.end - r.start));
    const breaks = runs.slice(1).map((r, i) => ({ from: new Date(runs[i].end).toISOString(), to: new Date(r.start).toISOString(), minutes: Math.round((r.start - runs[i].end) / 60000) }));
    return { userId: list[0].userId, roomId: list[0].roomId, totalMs, longestMs, fiveHours: longestMs >= FIVE_HOURS, sittingNow: list.some(s => !s.end), sessions: runs.length, breaks: breaks.slice(-20), firstAt: new Date(runs[0].start).toISOString(), lastAt: new Date(runs.at(-1)!.end).toISOString() };
  });
}

export function registerLiveParty(ctx: Row) {
  const { app, route, state, save, uid, now, fail, user, room, publicUser, cleanRoom, notify, io, blocked, admin, audit, login, hashPassword, checkPassword, emitRoom } = ctx;
  state.photoLikes ??= []; state.broadcasts ??= []; state.seatSessions ??= []; state.idBadgeSettings ??= {}; state.oauth ??= [];

  // Gift counters: backfill once from the ledger so old gifts count too.
  if (!state.giftCountsReady) {
    const totals = new Map<string, number>();
    for (const t of state.ledger) if (t.type === 'gift' && t.recipientId) totals.set(t.recipientId, (totals.get(t.recipientId) || 0) + (t.quantity || 1));
    for (const u of state.users) u.giftsReceived = totals.get(u.id) || 0;
    state.giftCountsReady = true; save();
  }
  for (const r of state.rooms) trackSeats(state, r);
  const sweep = setInterval(() => { let changed = false; for (const r of state.rooms) { const before = state.seatSessions.length; const open = state.seatSessions.filter((s: Row) => !s.end).length; trackSeats(state, r); if (state.seatSessions.length !== before || state.seatSessions.filter((s: Row) => !s.end).length !== open) changed = true; } if (changed) save(); }, 60000);
  sweep.unref?.();

  const friendsOf = (u: Row) => (u.following || []).filter((id: string) => (u.followers || []).includes(id));
  const dm = (from: Row, to: Row, extra: Row) => { const m = { id: uid(), fromId: from.id, toId: to.id, createdAt: now(), ...extra }; state.messages.push(m); io.to('user:' + from.id).to('user:' + to.id).emit('dm:message', m); return m; };

  // ---- 22, 23: photo likes and photo viewers -----------------------------------
  for (const method of ['post', 'delete'] as const) route(method, '/users/:id/photo-like', (req: any, u: Row) => {
    const t = user(req.params.id); if (t.id === u.id || t.disabled || blocked(u, t)) fail(400, 'INVALID_LIKE', 'You can’t like this photo');
    const had = state.photoLikes.some((l: Row) => l.userId === t.id && l.likerId === u.id);
    state.photoLikes = state.photoLikes.filter((l: Row) => !(l.userId === t.id && l.likerId === u.id));
    if (method === 'post') { state.photoLikes.push({ id: uid(), userId: t.id, likerId: u.id, photo: t.photo || '', at: now() }); if (!had) notify(t.id, 'photo-like', u.id, u.name + ' liked your profile photo'); }
    t.photoLikeCount = state.photoLikes.filter((l: Row) => l.userId === t.id).length; save();
    return { liked: method === 'post', likes: t.photoLikeCount };
  });
  route('post', '/users/:id/photo-view', (req: any, u: Row) => {
    const t = user(req.params.id); if (t.id === u.id || t.disabled || blocked(u, t)) return { ok: true };
    if (settingsOf(u).privacy.showVisits) { const v = (state.visits ??= []); v.push({ id: uid(), visitorId: u.id, userId: t.id, kind: 'photo', at: now() }); if (v.length > 5000) v.splice(0, v.length - 5000); save(); }
    return { ok: true };
  });
  route('get', '/me/photo-likes', (_: any, u: Row) => {
    const seen = new Set<string>(); const out: Row[] = [];
    for (const l of [...state.photoLikes].reverse()) { if (l.userId !== u.id || seen.has(l.likerId)) continue; const x = state.users.find((y: Row) => y.id === l.likerId); if (!x || x.disabled || blocked(u, x)) continue; seen.add(x.id); out.push({ user: publicUser(x), at: l.at }); }
    return out.slice(0, 100);
  });
  /** Counts and flags a profile page needs beyond the public user. */
  route('get', '/users/:id/social', (req: any, u: Row) => {
    const t = user(req.params.id); if (t.disabled || blocked(u, t)) fail(404, 'NOT_FOUND', 'User not found');
    return { photoLikes: state.photoLikes.filter((l: Row) => l.userId === t.id).length, likedByMe: state.photoLikes.some((l: Row) => l.userId === t.id && l.likerId === u.id), giftsReceived: t.giftsReceived || 0, followers: (t.followers || []).length, following: (t.following || []).length, friends: friendsOf(t).length, idBadge: badgeOf(t) };
  });

  // ---- 28: followers, following, friends, channels --------------------------------
  route('get', '/users/:id/relations', (req: any, u: Row) => {
    const t = user(req.params.id); if (t.disabled || blocked(u, t)) fail(404, 'NOT_FOUND', 'User not found');
    const type = z.enum(['friends', 'following', 'followers']).parse(req.query.type || 'friends');
    const ids: string[] = type === 'friends' ? friendsOf(t) : type === 'following' ? (t.following || []) : (t.followers || []);
    return ids.map(id => state.users.find((x: Row) => x.id === id)).filter((x: Row | undefined) => x && !x.disabled && !blocked(u, x)).reverse().map((x: Row) => ({ ...publicUser(x), followedByMe: (u.following || []).includes(x.id), inRoom: state.rooms.find((r: Row) => r.members.includes(x.id))?.id || null }));
  });
  route('get', '/me/channels', (_: any, u: Row) => state.rooms.filter((r: Row) => r.ownerId === u.id || (u.following || []).includes(r.ownerId)).map(cleanRoom));

  // ---- 27, 34: invite to a room (friends and following only) -------------------------
  route('get', '/rooms/:id/invitees', (req: any, u: Row) => {
    const r = room(req.params.id); const ids = [...new Set([...friendsOf(u), ...(u.following || [])])];
    const sent = new Set(state.messages.filter((m: Row) => m.kind === 'room-invite' && m.fromId === u.id && m.roomId === r.id && Date.now() - Date.parse(m.createdAt) < 3600000).map((m: Row) => m.toId));
    return ids.map(id => state.users.find((x: Row) => x.id === id)).filter((x: Row | undefined) => x && !x.disabled && !blocked(u, x)).map((x: Row) => ({ ...publicUser(x), friend: friendsOf(u).includes(x.id), inRoom: r.members.includes(x.id), invited: sent.has(x.id) }));
  });
  route('post', '/rooms/:id/invite', (req: any, u: Row) => {
    const r = room(req.params.id); const { userIds } = z.object({ userIds: z.array(z.string().max(80)).min(1).max(50) }).parse(req.body);
    const allowed = new Set([...friendsOf(u), ...(u.following || [])]); const sent: string[] = [];
    for (const id of userIds) {
      if (!allowed.has(id)) fail(403, 'INVITE_NOT_ALLOWED', 'You can invite only your friends and people you follow');
      const t = user(id); if (t.disabled || blocked(u, t)) continue;
      dm(u, t, { kind: 'room-invite', roomId: r.id, roomTitle: r.title, roomCover: r.cover || '', roomCode: r.code, roomMode: r.mode || 'party', text: `Join the channel to chat! ${u.name} invited you to "${r.title}".` });
      // Point 40: people the host or an admin invites can enter even while the room is locked (for 24 hours).
      if (r.ownerId === u.id || (r.admins || []).includes(u.id)) (r.invited ??= {})[t.id] = Date.now() + 86400000;
      sent.push(t.id);
    }
    save(); return { sent };
  });

  // ---- 32: voice messages in chat ----------------------------------------------
  route('post', '/users/:id/voice', (req: any, u: Row) => {
    const other = user(req.params.id); if (other.id === u.id || blocked(u, other)) fail(403, 'BLOCKED', 'Messaging unavailable');
    if (!settingsOf(other).privacy.dmFromStrangers && !(other.following || []).includes(u.id) && !state.messages.some((m: Row) => m.fromId === other.id && m.toId === u.id)) fail(403, 'DM_RESTRICTED', other.name + ' only accepts messages from people they follow');
    const b = z.object({ mediaId: z.string().max(60), duration: z.number().min(0).max(300).default(0) }).parse(req.body);
    const m = ownedMedia(state, u, b.mediaId, 'audio') || fail(400, 'BAD_MEDIA', 'Record the voice message first');
    const msg = dm(u, other, { kind: 'voice', text: '🎤 Voice message', mediaId: m.id, url: `/api/media/${m.id}`, duration: Math.round(b.duration) });
    save(); return msg;
  });

  // ---- 26: VIP ID badges ---------------------------------------------------------
  const badgeView = (b: typeof ID_BADGES[number]) => { const set = state.idBadgeSettings[b.id] || {}; return { ...b, price: set.price ?? b.price, days: set.days ?? 0, hidden: !!set.hidden }; };
  route('get', '/id-badges', (_: any, u: Row) => ID_BADGES.map(badgeView).filter(b => !b.hidden || (u.idBadges || []).some((o: Row) => o.id === b.id)).map(b => { const own = (u.idBadges || []).find((o: Row) => o.id === b.id && (!o.expiresAt || Date.parse(o.expiresAt) > Date.now())); return { ...b, owned: !!own, expiresAt: own?.expiresAt || null, equipped: u.idBadge === b.id && !!own }; }));
  route('post', '/id-badges/:id/buy', (req: any, u: Row) => {
    const base = ID_BADGES.find(b => b.id === req.params.id) || fail(404, 'NOT_FOUND', 'ID not found'); const b = badgeView(base);
    if (b.hidden) fail(409, 'UNAVAILABLE', 'This ID is not for sale right now');
    if ((u.coins || 0) < b.price) fail(409, 'INSUFFICIENT_COINS', 'Not enough coins');
    const prior = (u.idBadges || []).find((o: Row) => o.id === b.id); if (prior && !prior.expiresAt) fail(409, 'ALREADY_OWNED', 'You already own this ID');
    u.coins -= b.price; u.idBadges = (u.idBadges || []).filter((o: Row) => o.id !== b.id); const from = prior?.expiresAt && Date.parse(prior.expiresAt) > Date.now() ? Date.parse(prior.expiresAt) : Date.now();
    u.idBadges.push({ id: b.id, boughtAt: now(), expiresAt: b.days ? new Date(from + b.days * 86400000).toISOString() : null }); u.idBadge = b.id;
    state.ledger.push({ id: uid(), fromId: u.id, type: 'id-badge', amount: b.price, item: b.id, createdAt: now() }); save();
    return { coins: u.coins, idBadge: badgeOf(u) };
  });
  route('post', '/id-badges/:id/equip', (req: any, u: Row) => {
    const { on } = z.object({ on: z.boolean() }).parse(req.body);
    if (on) { const own = (u.idBadges || []).find((o: Row) => o.id === req.params.id && (!o.expiresAt || Date.parse(o.expiresAt) > Date.now())); if (!own) fail(403, 'NOT_OWNED', 'Buy this ID first'); u.idBadge = req.params.id; } else if (u.idBadge === req.params.id) u.idBadge = null;
    save(); return { idBadge: badgeOf(u) };
  });
  route('get', '/admin/id-badges', (_: any, u: Row) => { admin(u); return ID_BADGES.map(b => ({ ...badgeView(b), defaultPrice: b.price, owners: state.users.filter((x: Row) => (x.idBadges || []).some((o: Row) => o.id === b.id)).length })); });
  route('put', '/admin/id-badges/:id', (req: any, u: Row) => {
    admin(u); const b = ID_BADGES.find(x => x.id === req.params.id) || fail(404, 'NOT_FOUND', 'ID not found');
    const body = z.object({ price: z.number().int().min(0).max(100000000).optional(), days: z.number().int().min(0).max(3650).optional(), hidden: z.boolean().optional() }).parse(req.body);
    state.idBadgeSettings[b.id] = { ...(state.idBadgeSettings[b.id] || {}), ...body }; audit(u, 'id-badge.update', 'id-badge', b.id, body); save(); return badgeView(b);
  });

  // ---- 37: admin messages to everyone ------------------------------------------------
  route('post', '/admin/broadcast', (req: any, u: Row) => {
    admin(u); const b = z.object({ title: z.string().trim().max(80).default('Party App Team'), text: z.string().trim().min(1).max(2000) }).parse(req.body);
    const m = { id: uid(), title: b.title || 'Party App Team', text: b.text, at: now(), by: u.name }; state.broadcasts.push(m); if (state.broadcasts.length > 500) state.broadcasts.splice(0, state.broadcasts.length - 500);
    audit(u, 'broadcast.send', 'broadcast', m.id, { text: b.text.slice(0, 80) }); save(); io.emit('broadcast', m);
    return { ...m, recipients: state.users.filter((x: Row) => !x.disabled).length };
  });
  route('get', '/admin/broadcasts', (_: any, u: Row) => { admin(u); return [...state.broadcasts].reverse(); });
  route('get', '/me/broadcasts', (_: any, u: Row) => { const readAt = u.broadcastReadAt || ''; const items = [...state.broadcasts].reverse(); return { items, total: items.length, unread: items.filter(b => b.at > readAt).length }; });
  route('post', '/me/broadcasts/read', (_: any, u: Row) => { u.broadcastReadAt = now(); save(); return { unread: 0 }; });

  // ---- 35: seat time and room gifting for admins -------------------------------------
  const nameOf = (id: string) => state.users.find((x: Row) => x.id === id)?.name || 'Deleted user';
  const titleOf = (id: string) => state.rooms.find((x: Row) => x.id === id)?.title || 'Closed room';
  route('get', '/admin/seat-time', (req: any, u: Row) => {
    admin(u); const q = z.object({ roomId: z.string().max(80).optional(), userId: z.string().max(80).optional(), days: z.coerce.number().int().min(1).max(365).default(30) }).parse(req.query);
    const since = Date.now() - q.days * 86400000;
    const rows = seatReport(state.seatSessions.filter((s: Row) => (!q.roomId || s.roomId === q.roomId) && (!q.userId || s.userId === q.userId) && (s.end || Date.now()) >= since));
    return rows.map(r => ({ ...r, userName: nameOf(r.userId), roomTitle: titleOf(r.roomId) })).sort((a, b) => b.totalMs - a.totalMs);
  });
  route('get', '/admin/room-gifts', (req: any, u: Row) => {
    admin(u); const q = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }).parse(req.query); const since = new Date(Date.now() - q.days * 86400000).toISOString();
    const byRoom = new Map<string, Row>();
    for (const t of state.ledger) {
      if (t.type !== 'gift' || !t.roomId || t.createdAt < since) continue;
      const r = byRoom.get(t.roomId) || byRoom.set(t.roomId, { roomId: t.roomId, roomTitle: titleOf(t.roomId), gifts: 0, coins: 0, receivers: {} as Row, senders: {} as Row }).get(t.roomId)!;
      r.gifts += t.quantity || 1; r.coins += t.amount || 0;
      r.receivers[t.recipientId] = (r.receivers[t.recipientId] || 0) + (t.amount || 0); r.senders[t.fromId] = (r.senders[t.fromId] || 0) + (t.amount || 0);
    }
    const top = (m: Row) => Object.entries(m).sort((a: any, b: any) => b[1] - a[1]).slice(0, 5).map(([id, coins]) => ({ id, name: nameOf(id), coins }));
    return [...byRoom.values()].map((r: Row) => ({ ...r, receivers: top(r.receivers), senders: top(r.senders) }) as Row).sort((a, b) => b.coins - a.coins);
  });

  // ---- 31: phone sign-up with a generated password -----------------------------------
  const phoneSchema = z.string().trim().regex(/^\+?[0-9]{8,15}$/, 'Enter a valid mobile number');
  const makePassword = () => { const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; return Array.from({ length: 10 }, () => abc[randomInt(abc.length)]).join(''); };
  route('post', '/auth/phone/register', (req: any) => {
    const b = z.object({ phone: phoneSchema, name: z.string().trim().min(2).max(40) }).parse(req.body);
    if (state.users.some((x: Row) => x.phone === b.phone)) fail(409, 'PHONE_EXISTS', 'This number already has an account. Sign in with your password.');
    const password = makePassword();
    const u = { id: uid(), name: b.name, email: `phone-${b.phone.replace('+', '')}@phone.invalid`, phone: b.phone, password: hashPassword(password), avatar: '', photo: '', level: 1, bio: '', country: 'IN', followers: [], following: [], blocked: [], coins: 0, diamonds: 0, vip: false, role: 'user', demo: false };
    state.users.push(u); return { ...login(u), generatedPassword: password };
  }, false);
  route('post', '/auth/phone/login', (req: any) => {
    const b = z.object({ phone: phoneSchema, password: z.string().min(1).max(128) }).parse(req.body);
    const u = state.users.find((x: Row) => x.phone === b.phone);
    if (!checkPassword(u, b.password, 'phone:' + b.phone)) fail(401, 'INVALID_CREDENTIALS', 'Mobile number or password is incorrect');
    return login(u);
  }, false);

  // ---- 31: Google (Gmail) and Facebook sign-in -----------------------------------------
  const providers = {
    google: { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, auth: 'https://accounts.google.com/o/oauth2/v2/auth', scope: 'openid email profile' },
    facebook: { id: process.env.FACEBOOK_APP_ID, secret: process.env.FACEBOOK_APP_SECRET, auth: 'https://www.facebook.com/v19.0/dialog/oauth', scope: 'email,public_profile' },
  } as const;
  type Provider = keyof typeof providers;
  const publicApi = () => (process.env.PUBLIC_API_URL || 'https://ola-party.onrender.com').replace(/\/+$/, '').replace(/\/api$/, '');
  const callbackUrl = (p: Provider) => `${publicApi()}/api/auth/oauth/${p}/callback`;
  const okRedirect = (url: string) => /^partyapp:\/\//.test(url) || /^exp(\+[a-z0-9-]+)?:\/\//.test(url) || (process.env.CLIENT_ORIGIN || 'http://localhost:8081,http://localhost:19006').split(',').some(o => o && url.startsWith(o.trim()));
  route('get', '/auth/providers', () => ({ google: !!(providers.google.id && providers.google.secret), facebook: !!(providers.facebook.id && providers.facebook.secret), phonePassword: true }), false);
  app.get('/api/auth/oauth/:provider/start', (req: any, res: any) => {
    const p = req.params.provider as Provider; const cfg = providers[p]; const redirect = String(req.query.redirect || '');
    if (!cfg) return res.status(404).send('Unknown sign-in provider');
    if (!cfg.id || !cfg.secret) return res.status(503).send(`${p === 'google' ? 'Google' : 'Facebook'} sign-in is not set up yet.`);
    if (!okRedirect(redirect)) return res.status(400).send('Redirect not allowed');
    const st = randomBytes(18).toString('base64url'); state.oauth = state.oauth.filter((o: Row) => o.expiresAt > Date.now()); state.oauth.push({ state: st, provider: p, redirect, expiresAt: Date.now() + 600000 }); save();
    const params = new URLSearchParams({ client_id: cfg.id, redirect_uri: callbackUrl(p), response_type: 'code', scope: cfg.scope, state: st, ...(p === 'google' ? { prompt: 'select_account' } : {}) });
    res.redirect(`${cfg.auth}?${params}`);
  });
  const profileFrom = async (p: Provider, code: string): Promise<Row> => {
    const cfg = providers[p];
    if (p === 'google') {
      const tok = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code, client_id: cfg.id!, client_secret: cfg.secret!, redirect_uri: callbackUrl(p), grant_type: 'authorization_code' }) })).json() as Row;
      if (!tok.access_token) throw new Error('Google sign-in failed');
      const me = await (await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: 'Bearer ' + tok.access_token } })).json() as Row;
      return { key: 'google:' + me.sub, email: me.email_verified ? String(me.email || '').toLowerCase() : '', name: me.name, picture: me.picture };
    }
    const tok = await (await fetch(`https://graph.facebook.com/v19.0/oauth/access_token?${new URLSearchParams({ client_id: cfg.id!, client_secret: cfg.secret!, redirect_uri: callbackUrl(p), code })}`)).json() as Row;
    if (!tok.access_token) throw new Error('Facebook sign-in failed');
    const me = await (await fetch(`https://graph.facebook.com/me?fields=id,name,email,picture.type(large)&access_token=${encodeURIComponent(tok.access_token)}`)).json() as Row;
    return { key: 'facebook:' + me.id, email: String(me.email || '').toLowerCase(), name: me.name, picture: me.picture?.data?.url };
  };
  app.get('/api/auth/oauth/:provider/callback', async (req: any, res: any) => {
    const o = state.oauth.find((x: Row) => x.state === req.query.state && x.provider === req.params.provider && x.expiresAt > Date.now());
    if (!o) return res.status(400).send('Sign-in expired. Please try again.');
    state.oauth = state.oauth.filter((x: Row) => x !== o);
    const back = (q: Row) => res.redirect(o.redirect + (o.redirect.includes('?') ? '&' : '?') + new URLSearchParams(q));
    if (req.query.error || !req.query.code) return back({ oauthError: 'Sign-in was cancelled' });
    try {
      const p = await profileFrom(o.provider, String(req.query.code));
      let u = state.users.find((x: Row) => (x.oauth || []).includes(p.key)) || (p.email && state.users.find((x: Row) => x.email === p.email));
      if (u?.disabled) return back({ oauthError: 'This account is disabled' });
      if (!u) { u = { id: uid(), name: String(p.name || 'New friend').slice(0, 40), email: p.email || `${p.key.replace(':', '-')}@oauth.invalid`, password: '', avatar: '', photo: p.picture || '', level: 1, bio: '', country: 'IN', followers: [], following: [], blocked: [], coins: 0, diamonds: 0, vip: false, role: 'user', demo: false, oauth: [] }; state.users.push(u); }
      if (!(u.oauth ||= []).includes(p.key)) u.oauth.push(p.key);
      const code = randomBytes(24).toString('base64url'); state.oauth.push({ exchange: createHash('sha256').update(code).digest('hex'), userId: u.id, expiresAt: Date.now() + 120000 }); save();
      back({ oauth: code });
    } catch (e: any) { back({ oauthError: e.message || 'Sign-in failed' }); }
  });
  route('post', '/auth/oauth/exchange', (req: any) => {
    const { code } = z.object({ code: z.string().min(10).max(100) }).parse(req.body); const hash = createHash('sha256').update(code).digest('hex');
    const o = state.oauth.find((x: Row) => x.exchange === hash && x.expiresAt > Date.now()); if (!o) fail(401, 'OAUTH_EXPIRED', 'Sign-in expired. Please try again.');
    state.oauth = state.oauth.filter((x: Row) => x !== o); const u = user(o.userId); if (u.disabled) fail(403, 'ACCOUNT_DISABLED', 'This account is disabled');
    return login(u);
  }, false);

  // ---- 27: share links that open the app (room ID or profile), for WhatsApp, Facebook and others ----
  const esc = (t: string) => String(t).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
  const page = (title: string, line: string, deep: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(line)}"><style>body{margin:0;font-family:system-ui,sans-serif;background:linear-gradient(135deg,#1A0B3B,#4C1D95 55%,#C2185B);color:#fff;min-height:100vh;display:flex;align-items:center;justify-content:center;text-align:center}main{padding:32px;max-width:360px}h1{font-size:24px;margin:0 0 8px}p{opacity:.85;line-height:1.5}a{display:inline-block;margin-top:18px;padding:14px 26px;border-radius:30px;background:#FF2E74;color:#fff;text-decoration:none;font-weight:800}</style></head><body><main><h1>${esc(title)}</h1><p>${esc(line)}</p><a href="${esc(deep)}">Open in Party App</a></main></body></html>`;
  app.get('/r/:code', (req: any, res: any) => { const code = String(req.params.code).replace(/[^0-9A-Za-z-]/g, '').slice(0, 40); const r = state.rooms.find((x: Row) => x.code === code || x.id === code); res.type('html').set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'").send(page(r ? r.title : code === 'app' ? 'Party App' : 'Party App room', r ? `Join "${r.title}" on Party App. Room ID ${r.code}.` : code === 'app' ? 'Live voice rooms. Real people. Good vibes.' : 'This room is not open right now.', code === 'app' ? 'partyapp://' : `partyapp://room/${code}`)); });
  app.get('/u/:id', (req: any, res: any) => { const id = String(req.params.id).replace(/[^0-9A-Za-z-]/g, '').slice(0, 80); const u = state.users.find((x: Row) => x.id === id && !x.disabled); res.type('html').set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'").send(page(u ? u.name : 'Party App', u ? `Say hi to ${u.name} on Party App.` : 'Live voice rooms. Real people.', `partyapp://user/${id}`)); });

  return { close: () => clearInterval(sweep), emitRoom };
}
