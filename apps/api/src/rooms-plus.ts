// "Live Party" PDF points 39-47, 3 and 4: instant search by user ID or room ID, room photo and
// room background, seat count, room delete, one room per menu, rooms closing after 48 hours with no
// host on the first seat, and the Customer Care chat.
import { z } from 'zod';

type Row = Record<string, any>;

/** The 10-digit ID shown on profiles. Same formula as the app (apps/mobile/src/utils.ts shortId). */
export function shortIdOf(id = '') {
  const h = [...String(id)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return String(1000000000 + (h % 8999999999)).slice(0, 10);
}

/** Point 4: the four menus a room can belong to. Each person can own one room in each. */
export type Sector = 'party' | 'video' | 'game' | 'live';
export const SECTOR_NAMES: Record<Sector, string> = { party: 'Party room', video: 'Video camera room', game: 'Game room', live: 'Live room' };
export const sectorOf = (r: Row): Sector => r.mode === 'live' ? 'live' : r.mode === 'video' ? 'video' : r.category === 'Gaming' || r.ludo ? 'game' : 'party';

/** Point 47 "Room seat": how many seats a room can have. */
export const SEAT_COUNTS = [5, 8, 10, 12, 15] as const;
/** Point 4: a room closes when neither the host nor a room admin has sat on the first seat for this long. */
export const AUTO_DELETE_MS = 48 * 3600 * 1000;
const IMAGE_MAX = 600_000; // characters of base64 text, as for profile photos

/** Remembers when the host or an admin last sat on the first seat. */
export function markHost(r: Row, at = Date.now()) {
  const first = r.seats?.[0]?.userId;
  if (first && (first === r.ownerId || (r.admins || []).includes(first))) r.hostSeenAt = at;
}

const ranked = (list: Row[], score: (x: Row) => number) => list.map(x => ({ sc: score(x), x })).filter(o => o.sc < 9).sort((a, b) => a.sc - b.sc).slice(0, 20).map(o => o.x);

export function registerRoomsPlus(ctx: Row) {
  const { app, route, state, save, uid, now, fail, user, room, owner, mod, publicUser, cleanRoom, notify, io, blocked, admin, audit, emitRoom, revokeRtc } = ctx;
  state.roomImages ??= {}; state.support ??= []; state.supportStaffRead ??= {};
  // Rooms from before this change get a fresh 48 hours.
  for (const r of state.rooms) if (!r.hostSeenAt) r.hostSeenAt = Date.now();

  // ---- 41: one search box for people (by ID or name) and rooms (by ID or name), in every menu ----
  route('get', '/search', (req: any, u: Row) => {
    const q = String(req.query.q || '').trim().toLowerCase().slice(0, 60); if (!q) return { users: [], rooms: [] };
    const digits = /^\d{3,}$/.test(q);
    const people = state.users.filter((x: Row) => !x.disabled && !x.deleted && !String(x.id).startsWith('bot-') && !blocked(u, x));
    const score = (x: Row) => { const sid = shortIdOf(x.id); return sid === q || x.id === q ? 0 : digits && sid.startsWith(q) ? 1 : x.name.toLowerCase().startsWith(q) ? 2 : x.name.toLowerCase().includes(q) ? 3 : 9; };
    const users = ranked(people, score).map((x: Row) => ({ ...publicUser(x), followedByMe: (u.following || []).includes(x.id), inRoom: state.rooms.find((r: Row) => r.members.includes(x.id))?.id || null }));
    const rscore = (r: Row) => r.code === q || r.id === q ? 0 : digits && String(r.code || '').startsWith(q) ? 1 : r.title.toLowerCase().startsWith(q) ? 2 : r.title.toLowerCase().includes(q) ? 3 : 9;
    const rooms = ranked(state.rooms.filter((r: Row) => !blocked(u, state.users.find((x: Row) => x.id === r.ownerId) || { id: '', blocked: [] })), rscore).map((r: Row) => ({ ...cleanRoom(r), sector: sectorOf(r) }));
    return { users, rooms };
  });
  route('get', '/me/rooms', (_: any, u: Row) => state.rooms.filter((r: Row) => r.ownerId === u.id).map((r: Row) => ({ ...cleanRoom(r), sector: sectorOf(r), closesAt: new Date((r.hostSeenAt || Date.now()) + AUTO_DELETE_MS).toISOString() })));

  // ---- 3 and 47: room photo and room background ------------------------------------------
  const imageSchema = z.object({ data: z.string().max(IMAGE_MAX, 'That photo is too large. Choose a smaller one.').regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'Choose a JPEG, PNG or WebP photo') });
  for (const kind of ['cover', 'background'] as const) {
    route('post', `/rooms/:id/${kind}`, (req: any, u: Row) => {
      const r = room(req.params.id); mod(r, u); const { data } = imageSchema.parse(req.body);
      const key = `${r.id}-${kind}`; state.roomImages[key] = data; r[kind] = `/api/room-images/${key}?v=${Date.now()}`;
      save(); emitRoom(r); return cleanRoom(r);
    });
    route('delete', `/rooms/:id/${kind}`, (req: any, u: Row) => {
      const r = room(req.params.id); mod(r, u); delete state.roomImages[`${r.id}-${kind}`]; r[kind] = '';
      save(); emitRoom(r); return cleanRoom(r);
    });
  }
  app.get('/api/room-images/:key', (req: any, res: any) => {
    const data: string | undefined = state.roomImages[String(req.params.key)]; if (!data) return res.status(404).end();
    const [, type, b64] = data.match(/^data:(image\/[a-z]+);base64,(.+)$/) || [];
    res.set({ 'Content-Type': type, 'Cache-Control': 'public, max-age=86400', 'Cross-Origin-Resource-Policy': 'cross-origin', 'X-Content-Type-Options': 'nosniff' }).send(Buffer.from(b64, 'base64'));
  });

  // ---- 47: Room seat (how many seats) --------------------------------------------------------
  route('post', '/rooms/:id/seat-count', async (req: any, u: Row) => {
    const r = room(req.params.id); mod(r, u);
    const { count } = z.object({ count: z.number().int().refine(n => (SEAT_COUNTS as readonly number[]).includes(n), 'Choose 5, 8, 10, 12 or 15 seats') }).parse(req.body);
    for (const seat of r.seats.slice(count)) if (seat.userId) { revokeRtc(r.id, seat.userId); r.cams = (r.cams || []).filter((id: string) => id !== seat.userId); }
    r.seats = r.seats.slice(0, count); while (r.seats.length < count) r.seats.push({ index: r.seats.length, userId: null, muted: false, locked: false });
    r.seatCount = count; save(); emitRoom(r); return cleanRoom(r);
  });

  // ---- 46 and 4: deleting a room (host only, never admins) and closing idle rooms -----------------
  const closeRoom = (r: Row, reason: string) => {
    state.rooms = state.rooms.filter((x: Row) => x.id !== r.id);
    delete state.roomImages[`${r.id}-cover`]; delete state.roomImages[`${r.id}-background`];
    for (const id of [...r.members, ...r.seats.map((s: Row) => s.userId).filter(Boolean)]) revokeRtc(r.id, id);
    io.to('room:' + r.id).emit('room:deleted', { roomId: r.id, reason });
    io.in('room:' + r.id).socketsLeave('room:' + r.id);
  };
  route('delete', '/rooms/:id', (req: any, u: Row) => {
    const r = room(req.params.id); owner(r, u); closeRoom(r, 'The host closed this room.'); save(); return { ok: true };
  });
  const sweepIdle = () => {
    const cutoff = Date.now() - AUTO_DELETE_MS; let changed = false;
    for (const r of [...state.rooms]) {
      markHost(r);
      if (r.demo || (r.hostSeenAt || 0) > cutoff) continue;
      closeRoom(r, 'This room closed because nobody hosted it for 48 hours.');
      notify(r.ownerId, 'room-closed', 'system', `Your room "${r.title}" closed because neither you nor a room admin sat on the first seat for 48 hours.`);
      changed = true;
    }
    if (changed) save();
  };
  const sweep = setInterval(sweepIdle, 5 * 60000); sweep.unref?.();

  // ---- 43: Chat with Customer Care --------------------------------------------------------
  const thread = (userId: string) => state.support.filter((m: Row) => m.userId === userId);
  const unreadFor = (u: Row) => thread(u.id).filter((m: Row) => m.from === 'staff' && m.at > (u.supportReadAt || '')).length;
  route('get', '/me/support', (_: any, u: Row) => ({ messages: thread(u.id).slice(-200), unread: unreadFor(u) }));
  route('post', '/me/support', (req: any, u: Row) => {
    const { text } = z.object({ text: z.string().trim().min(1).max(2000) }).parse(req.body);
    const hourAgo = new Date(Date.now() - 3600000).toISOString();
    if (thread(u.id).filter((m: Row) => m.from === 'user' && m.at > hourAgo).length >= 30) fail(429, 'TOO_MANY', 'You have sent a lot of messages. Customer Care will reply soon.');
    const m = { id: uid(), userId: u.id, from: 'user', text, at: now() }; state.support.push(m);
    if (state.support.length > 20000) state.support.splice(0, state.support.length - 20000);
    save(); return m;
  });
  route('post', '/me/support/read', (_: any, u: Row) => { u.supportReadAt = now(); save(); return { unread: 0 }; });
  route('get', '/admin/support', (_: any, u: Row) => {
    admin(u); const byUser = new Map<string, Row[]>();
    for (const m of state.support) (byUser.get(m.userId) || byUser.set(m.userId, []).get(m.userId)!).push(m);
    return [...byUser.entries()].map(([userId, list]) => { const x = state.users.find((y: Row) => y.id === userId); const read = state.supportStaffRead[userId] || ''; return { user: x ? { ...publicUser(x), email: x.email, phone: x.phone || '' } : { id: userId, name: 'Deleted user' }, last: list.at(-1), count: list.length, unread: list.filter(m => m.from === 'user' && m.at > read).length }; }).sort((a, b) => String(b.last?.at).localeCompare(String(a.last?.at)));
  });
  route('get', '/admin/support/:userId', (req: any, u: Row) => { admin(u); const id = String(req.params.userId); state.supportStaffRead[id] = now(); save(); return thread(id).slice(-500); });
  route('post', '/admin/support/:userId', (req: any, u: Row) => {
    admin(u); const target = user(String(req.params.userId)); const { text } = z.object({ text: z.string().trim().min(1).max(2000) }).parse(req.body);
    const m = { id: uid(), userId: target.id, from: 'staff', staffName: u.name, text, at: now() }; state.support.push(m); state.supportStaffRead[target.id] = now();
    audit(u, 'support.reply', 'user', target.id, { text: text.slice(0, 80) });
    notify(target.id, 'support', 'customer-care', 'Customer Care: ' + text.slice(0, 80)); io.to('user:' + target.id).emit('support:message', m);
    save(); return m;
  });

  return { close: () => clearInterval(sweep), sweepIdle };
}
