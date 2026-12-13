// Ludo invites and quick matches.
// Invite: a player at a Ludo table sends a friend an invite card in their DMs; the friend taps Join and takes a seat.
// Quick match: people who tap "Quick match" with the same entry fee are seated together at a new table.
// When the wait runs out, free games fill the empty seats with computer players; coin games never get computer players.
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { skinOf } from './ludo-coins.js';
type Row = Record<string, any>;

/** How long a quick match waits for more people before it starts with whoever is there. */
export const MATCH_WAIT_MS = Number(process.env.LUDO_MATCH_WAIT_MS) || 15000;
/** A searching player who hasn't checked in for this long has closed the screen and is dropped from the queue. */
const MATCH_IDLE_MS = 12000;
/** A quick-match room is removed this long after its game ends. */
const MATCH_ROOM_TTL_MS = 10 * 60000;
/** Most invites one table can send. */
const MAX_INVITES = 30;

type Entry = { userId: string; stake: number; at: number; seen: number };

/**
 * Groups waiting players with the same entry fee into tables. Pure, so it can be tested on its own.
 * Returns the tables to open (`humans`, plus how many computer players to add) and the people whose
 * coin search ran out with nobody to play.
 */
export function planMatches(queue: Entry[], now: number, waitMs = MATCH_WAIT_MS) {
  const tables: { stake: number; humans: string[]; bots: number }[] = []; const noMatch: string[] = [];
  const byStake = new Map<number, Entry[]>();
  for (const e of [...queue].sort((a, b) => a.at - b.at)) byStake.set(e.stake, [...(byStake.get(e.stake) || []), e]);
  for (const [stake, list] of byStake) {
    let rest = list;
    while (rest.length >= 4) { tables.push({ stake, humans: rest.slice(0, 4).map(e => e.userId), bots: 0 }); rest = rest.slice(4); }
    if (!rest.length || rest[0].at + waitMs > now) continue;
    if (stake === 0) tables.push({ stake, humans: rest.map(e => e.userId), bots: 4 - rest.length });
    else if (rest.length >= 2) tables.push({ stake, humans: rest.map(e => e.userId), bots: 0 });
    else noMatch.push(rest[0].userId);
  }
  return { tables, noMatch };
}

export function registerLudoMatch(ctx: Row, ludo: Row) {
  const { route, state, save, uid, now, fail, room, member, io, gameView, emitRoom, user, blocked, settingsOf, publicUser } = ctx;
  const { find, emit, coins, startGame, unwatch } = ludo;
  const isMod = (r: Row, id: string) => r.ownerId === id || (r.admins || []).includes(id);
  const seatsLeft = (g: Row) => 4 - g.playerIds.length;
  /** Adds a person to the room the way joining does (member list, live updates). */
  const addToRoom = (r: Row, id: string) => {
    if (!r.members.includes(id)) r.members.push(id);
    for (const s of io.sockets.sockets.values()) if (s.data.userId === id) s.join('room:' + r.id);
  };

  // ---------- Invites ----------
  /** People the inviter can invite: who they follow, their followers and the room, minus players and blocked people. */
  route('get', '/games/:id/ludo-invitees', (req: any, u: Row) => {
    const g = find(req.params.id); const r = room(g.roomId); member(r, u);
    const ids = [...new Set<string>([...(u.following || []), ...(u.followers || []), ...r.members])].filter(id => id !== u.id && !g.playerIds.includes(id));
    return ids.map(id => state.users.find((x: Row) => x.id === id)).filter((x: Row | undefined) => x && !x.disabled && !blocked(u, x)).slice(0, 60)
      .map((x: Row) => ({ ...publicUser(x), invited: !!g.invited?.[x.id], inRoom: r.members.includes(x.id) }));
  });
  route('post', '/games/:id/ludo-invite', (req: any, u: Row) => {
    const { userId } = z.object({ userId: z.string() }).parse(req.body);
    const g = find(req.params.id); const r = room(g.roomId); member(r, u);
    if (g.status !== 'waiting') fail(409, 'GAME_STARTED', 'This game has already started'); if (!seatsLeft(g)) fail(409, 'GAME_FULL', 'This table is full');
    const t = user(userId);
    if (t.id === u.id) fail(400, 'INVALID_INVITE', 'You are already at this table');
    if (t.disabled || blocked(u, t)) fail(403, 'BLOCKED', 'You can’t invite this person');
    if (g.playerIds.includes(t.id)) fail(409, 'ALREADY_PLAYING', `${t.name} is already at this table`);
    // Same rule as direct messages: some people only take messages from people they follow.
    if (!settingsOf(t).privacy.dmFromStrangers && !(t.following || []).includes(u.id) && !state.messages.some((m: Row) => m.fromId === t.id && m.toId === u.id)) fail(403, 'DM_RESTRICTED', `${t.name} only accepts messages from people they follow`);
    g.invited ??= {};
    const sent = g.invited[t.id] && state.messages.find((m: Row) => m.id === g.invited[t.id].messageId);
    if (sent) return sent; // one invite per person per table
    if (Object.keys(g.invited).length >= MAX_INVITES) fail(429, 'TOO_MANY_INVITES', 'This table has sent the most invites it can');
    const stake = g.stake || 0;
    // No roomId on purpose: messages with a roomId are room chat, this one is a direct message.
    const m = { id: uid(), fromId: u.id, toId: t.id, kind: 'ludo-invite', gameId: g.id, tableRoomId: r.id, roomTitle: r.title, stake, text: `${u.name} invited you to play Ludo${stake ? ` for ${stake} coins` : ''}. Tap Join to take a seat.`, createdAt: now() };
    state.messages.push(m); g.invited[t.id] = { fromId: u.id, messageId: m.id, at: m.createdAt };
    save(); io.to('user:' + u.id).to('user:' + t.id).emit('dm:message', m); return m;
  });
  /** One Ludo table, for room members and for people who were invited to it (the invite card reads this). */
  route('get', '/games/:id/ludo', (req: any, u: Row) => {
    const g = find(req.params.id); const r = state.rooms.find((x: Row) => x.id === g.roomId);
    if (!r?.members.includes(u.id) && !g.invited?.[u.id]) fail(403, 'ROOM_MEMBERSHIP_REQUIRED', 'Join this room first');
    return { ...gameView(g), roomTitle: r?.title || 'Ludo table', roomGone: !r };
  });
  /** Invited person takes a seat: joins the room (a private room only lets them in when the host or an admin invited them). */
  route('post', '/games/:id/ludo-accept', (req: any, u: Row) => {
    const g = find(req.params.id); const inv = g.invited?.[u.id]; if (!inv) fail(403, 'NOT_INVITED', 'This invite isn’t for you');
    const r = room(g.roomId);
    if (blocked(u, user(r.ownerId)) || blocked(u, user(inv.fromId))) fail(403, 'BLOCKED', 'Room unavailable');
    if (g.playerIds.includes(u.id)) { addToRoom(r, u.id); return gameView(g); }
    if (g.status !== 'waiting') fail(409, 'GAME_STARTED', 'This game has already started'); if (!seatsLeft(g)) fail(409, 'GAME_FULL', 'This table is full');
    if (r.locked && !r.members.includes(u.id) && !isMod(r, inv.fromId)) fail(403, 'ROOM_LOCKED', 'This room is private. Ask the host for the password.');
    coins.charge(g, u); addToRoom(r, u.id); g.playerIds.push(u.id); unwatch(g, u.id); (g.skins ??= {})[u.id] = skinOf(u);
    save(); emitRoom(r); emit(g); return gameView(g);
  });

  // ---------- Quick match ----------
  const queue = new Map<string, Entry>();
  const results = new Map<string, { status: 'matched' | 'no-match'; stake: number; gameId?: string; roomId?: string; reason?: string; at: number }>();
  const view = (u: Row) => {
    const e = queue.get(u.id);
    if (e) {
      const others = [...queue.values()].filter(x => x.stake === e.stake && x.userId !== u.id).sort((a, b) => a.at - b.at).slice(0, 3)
        .map(x => state.users.find((y: Row) => y.id === x.userId)).filter(Boolean).map((y: Row) => ({ id: y.id, name: y.name, photo: y.photo || '' }));
      const first = Math.min(...[...queue.values()].filter(x => x.stake === e.stake).map(x => x.at));
      return { status: 'searching', stake: e.stake, startedAt: new Date(e.at).toISOString(), startsBy: new Date(first + MATCH_WAIT_MS).toISOString(), waitMs: MATCH_WAIT_MS, others };
    }
    const r = results.get(u.id); if (r) return r;
    return { status: 'idle' };
  };

  /** Opens a quick-match room and table for these people and starts the game. */
  function openTable(stake: number, humans: Row[], bots: number) {
    const host = humans[0];
    const r: Row = { id: uid(), code: String(10000000 + randomInt(89999999)), notice: 'Quick match. Good luck!', title: 'Ludo quick match', description: 'Ludo with new people', category: 'Gaming', cover: '', ownerId: host.id, members: [], seats: Array.from({ length: 12 }, (_, index) => ({ index, userId: null, muted: false, locked: false })), locked: false, password: null, theme: 'teal', demo: false, ludoMatch: true, createdAt: now() };
    state.rooms.push(r);
    const g: Row = { id: uid(), type: 'ludo', roomId: r.id, hostId: host.id, playerIds: [], bots: {}, colors: {}, tokens: {}, forfeited: [], turn: null, dice: null, sixes: 0, phase: 'lobby', status: 'waiting', winnerId: null, log: [], stake, paid: [], skins: {}, quickMatch: true, createdAt: now() };
    state.games.push(g);
    for (const u of humans) { coins.charge(g, u); addToRoom(r, u.id); g.playerIds.push(u.id); g.skins[u.id] = skinOf(u); }
    for (let n = 1; n <= bots; n++) { const id = 'bot-' + uid().slice(0, 8); g.bots[id] = { id, name: `Computer ${n}`, photo: '', level: 1, bot: true }; g.playerIds.push(id); }
    startGame(g); emitRoom(r);
    for (const u of humans) { results.set(u.id, { status: 'matched', stake, gameId: g.id, roomId: r.id, at: Date.now() }); io.to('user:' + u.id).emit('ludo:matched', { gameId: g.id, roomId: r.id }); }
  }

  function tick() {
    const t = Date.now();
    for (const [id, e] of queue) if (t - e.seen > MATCH_IDLE_MS) queue.delete(id);
    for (const [id, r] of results) if (t - r.at > 120000) results.delete(id);
    const { tables, noMatch } = planMatches([...queue.values()], t);
    let changed = false;
    for (const plan of tables) {
      // Someone may have spent their coins while waiting: they drop out, the rest keep searching.
      const humans = plan.humans.map(id => state.users.find((x: Row) => x.id === id)).filter(Boolean) as Row[];
      const short = humans.filter(u => (u.coins || 0) < plan.stake);
      for (const u of short) { queue.delete(u.id); results.set(u.id, { status: 'no-match', stake: plan.stake, reason: 'coins', at: t }); }
      const ready = humans.filter(u => !short.includes(u));
      if (short.length && (plan.stake > 0 ? ready.length < 2 : !ready.length)) continue;
      for (const u of ready) queue.delete(u.id);
      openTable(plan.stake, ready, plan.stake ? 0 : 4 - ready.length); changed = true;
    }
    for (const id of noMatch) { const e = queue.get(id); queue.delete(id); results.set(id, { status: 'no-match', stake: e?.stake ?? 0, reason: 'nobody', at: t }); }
    // Quick-match rooms are only for their game: remove them a while after it ends.
    for (const r of [...state.rooms]) {
      if (!r.ludoMatch) continue;
      const open = state.games.some((g: Row) => g.type === 'ludo' && g.roomId === r.id && (g.status === 'waiting' || g.status === 'playing'));
      if (open) { r.endedAt = null; continue; }
      if (!r.endedAt) { r.endedAt = t; changed = true; continue; }
      if (t - r.endedAt > MATCH_ROOM_TTL_MS) { state.rooms = state.rooms.filter((x: Row) => x.id !== r.id); state.messages = state.messages.filter((m: Row) => m.roomId !== r.id); changed = true; }
    }
    if (changed) save();
  }
  const timer = setInterval(tick, Math.max(100, Math.min(1000, Math.floor(MATCH_WAIT_MS / 3)))); timer.unref?.();

  route('get', '/ludo/match', (_: any, u: Row) => { const e = queue.get(u.id); if (e) e.seen = Date.now(); return view(u); });
  route('post', '/ludo/match', (req: any, u: Row) => {
    const { stake } = z.object({ stake: coins.stakeSchema }).parse(req.body || {});
    if ((u.coins || 0) < stake) fail(409, 'INSUFFICIENT_COINS', `Entry fee is ${stake} coins. Add coins to your wallet first.`);
    results.delete(u.id); const t = Date.now();
    const cur = queue.get(u.id);
    queue.set(u.id, { userId: u.id, stake, at: cur && cur.stake === stake ? cur.at : t, seen: t });
    tick(); return view(u);
  });
  route('post', '/ludo/match/cancel', (_: any, u: Row) => { queue.delete(u.id); results.delete(u.id); return { status: 'idle' }; });
}
