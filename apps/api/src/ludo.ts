// Ludo for 2-4 players (people or computer players) inside a room.
// Token position: -1 = in the yard, 0..50 = main track (relative to the player's start),
// 51..55 = home column, 56 = reached home.
import { z } from 'zod';
import { ludoCoins, skinOf } from './ludo-coins.js';
import { registerLudoMatch } from './ludo-match.js';
type Row = Record<string, any>;

export const LUDO_COLORS = ['red', 'green', 'yellow', 'blue'] as const;
export const OFFSETS: Record<string, number> = { red: 0, green: 13, yellow: 26, blue: 39 };
export const SAFE_SQUARES = [0, 8, 13, 21, 26, 34, 39, 47];
export const HOME = 56;
export const absoluteSquare = (color: string, progress: number) => (progress + OFFSETS[color]) % 52;
const COLOR_SETS: Record<number, string[]> = { 2: ['red', 'yellow'], 3: ['red', 'green', 'yellow'], 4: ['red', 'green', 'yellow', 'blue'] };

export function legalMoves(g: Row, playerId: string, dice: number): number[] {
  const tokens: number[] = g.tokens?.[playerId] || [];
  return tokens.map((pos, i) => ((pos === -1 && dice === 6) || (pos >= 0 && pos + dice <= HOME) ? i : -1)).filter(i => i >= 0);
}

export function applyMove(g: Row, playerId: string, token: number, dice: number) {
  const color = g.colors[playerId]; const tokens: number[] = g.tokens[playerId];
  const from = tokens[token]; const to = from === -1 ? 0 : from + dice; tokens[token] = to;
  // Tokens sent back to their yard by this move, so the app can walk them back home.
  const victims: { playerId: string; token: number; from: number }[] = [];
  if (to <= 50) {
    const square = absoluteSquare(color, to);
    if (!SAFE_SQUARES.includes(square)) {
      for (const other of g.playerIds as string[]) {
        if (other === playerId || g.forfeited?.includes(other)) continue;
        g.tokens[other] = g.tokens[other].map((p: number, i: number) => (p >= 0 && p <= 50 && absoluteSquare(g.colors[other], p) === square ? (victims.push({ playerId: other, token: i, from: p }), -1) : p));
      }
    }
  }
  return { from, to, captured: victims.length > 0, victims, finished: to === HOME };
}

// Players who left mid-game (forfeited) are skipped when the turn passes.
const nextPlayer = (g: Row) => { const ids: string[] = g.playerIds; let i = ids.indexOf(g.turn); for (let k = 0; k < ids.length; k++) { i = (i + 1) % ids.length; if (!g.forfeited?.includes(ids[i])) return ids[i]; } return g.turn; };
const nameOf = (g: Row, id: string, users: Row[]) => g.bots?.[id]?.name || users.find(u => u.id === id)?.name || 'Player';

// Applies a roll for the current player. Returns the legal moves left to choose from (empty when the turn moved on).
export function doRoll(g: Row, dice: number, users: Row[] = []): number[] {
  g.dice = dice; g.rolls = (g.rolls || 0) + 1; g.sixes = dice === 6 ? (g.sixes || 0) + 1 : 0;
  const who = nameOf(g, g.turn, users);
  if (g.sixes === 3) { g.sixes = 0; g.log = [`${who} rolled three sixes and lost the turn`, ...(g.log || [])].slice(0, 6); g.turn = nextPlayer(g); g.phase = 'roll'; return []; }
  const moves = legalMoves(g, g.turn, dice);
  if (!moves.length) { g.log = [`${who} rolled ${dice}, no move`, ...(g.log || [])].slice(0, 6); if (dice !== 6) { g.turn = nextPlayer(g); g.sixes = 0; } g.phase = 'roll'; return []; }
  g.phase = 'move'; return moves;
}

export function doMove(g: Row, token: number, users: Row[] = []) {
  const id = g.turn; const r = applyMove(g, id, token, g.dice); const who = nameOf(g, id, users);
  g.lastMove = { playerId: id, token, dice: g.dice, from: r.from, to: r.to, captured: r.captured, victims: r.victims, at: Date.now() };
  g.log = [`${who} moved ${g.dice}${r.captured ? ' and captured a token' : ''}${r.finished ? ' and reached home' : ''}`, ...(g.log || [])].slice(0, 6);
  if (g.tokens[id].every((p: number) => p === HOME)) { g.status = 'finished'; g.winnerId = id; g.phase = 'done'; g.log = [`${who} won the game`, ...g.log].slice(0, 6); return r; }
  if (!(g.dice === 6 || r.captured || r.finished)) { g.turn = nextPlayer(g); g.sixes = 0; }
  g.phase = 'roll'; return r;
}

/** Leaving a Ludo seat. Before the start it just frees the seat; mid-game it counts as a defeat. */
export function forfeit(g: Row, playerId: string, users: Row[] = []): 'left' | 'forfeit' | 'none' {
  if (!g.playerIds.includes(playerId) || g.forfeited?.includes(playerId) || g.status === 'finished') return 'none';
  const who = nameOf(g, playerId, users);
  if (g.status === 'waiting') {
    g.playerIds = g.playerIds.filter((id: string) => id !== playerId); delete g.bots?.[playerId];
    if (g.hostId === playerId) { const human = g.playerIds.find((id: string) => !g.bots?.[id]); if (human) g.hostId = human; else { g.status = 'finished'; g.phase = 'done'; g.cancelled = true; } }
    return 'left';
  }
  g.forfeited = [...(g.forfeited || []), playerId];
  g.log = [`${who} left the seat and lost the game`, ...(g.log || [])].slice(0, 6);
  const active: string[] = g.playerIds.filter((id: string) => !g.forfeited.includes(id));
  const humans = active.filter(id => !g.bots?.[id]);
  if (active.length <= 1 || !humans.length) {
    const progress = (id: string) => (g.tokens[id] || []).reduce((n: number, p: number) => n + (p < 0 ? 0 : p), 0);
    const winner = active.slice().sort((a, b) => progress(b) - progress(a))[0] || null;
    g.status = 'finished'; g.phase = 'done'; g.winnerId = winner;
    if (winner) g.log = [`${nameOf(g, winner, users)} won the game`, ...g.log].slice(0, 6);
    return 'forfeit';
  }
  if (g.turn === playerId) { g.turn = nextPlayer(g); g.sixes = 0; g.phase = 'roll'; }
  return 'forfeit';
}

/** Small view of a room's open Ludo table, shown on party list cards and the Game tab. */
export function ludoSummary(games: Row[] | undefined, roomId: string, users: Row[]) {
  const g = (games || []).filter(x => x.type === 'ludo' && x.roomId === roomId && (x.status === 'waiting' || x.status === 'playing')).at(-1);
  if (!g) return null;
  const players = g.playerIds.filter((id: string) => !g.forfeited?.includes(id)).map((id: string) => { const b = g.bots?.[id]; const u = b ? null : users.find(x => x.id === id); return { id, name: b?.name || u?.name || 'Player', photo: b ? '' : u?.photo || '', bot: !!b }; });
  return { id: g.id, status: g.status, hostId: g.hostId, players, seats: 4 };
}

// Computer player: capture first, then reach home, then leave the yard, otherwise move the furthest token.
export function botChoice(g: Row, id: string, moves: number[]): number {
  const color = g.colors[id]; const tokens: number[] = g.tokens[id];
  const score = (i: number) => {
    const from = tokens[i]; const to = from === -1 ? 0 : from + g.dice;
    if (to <= 50 && !SAFE_SQUARES.includes(absoluteSquare(color, to))) { const sq = absoluteSquare(color, to); for (const o of g.playerIds) if (o !== id && g.tokens[o].some((p: number) => p >= 0 && p <= 50 && absoluteSquare(g.colors[o], p) === sq)) return 1000; }
    if (to === HOME) return 900; if (from === -1) return 800; if (to > 50) return 500 + to; if (SAFE_SQUARES.includes(absoluteSquare(color, to))) return 400 + to; return to;
  };
  return moves.slice().sort((a, b) => score(b) - score(a))[0];
}

export function registerLudo(ctx: Row) {
  const { route, state, save, uid, now, fail, room, member, io, gameView, emitRoom } = ctx;
  state.games ??= [];
  const timers = new Set<string>();
  const find = (id: string) => state.games.find((x: Row) => x.id === id && x.type === 'ludo') || fail(404, 'NOT_FOUND', 'Ludo game not found');
  // Room cards show who sits at the Ludo table, so the room is re-sent whenever the table changes.
  const emit = (g: Row) => { io.to('room:' + g.roomId).emit('game:updated', gameView(g)); const r = state.rooms.find((x: Row) => x.id === g.roomId); if (r && emitRoom) emitRoom(r); };
  const roll = () => 1 + Math.floor(Math.random() * 6);
  const coins = ludoCoins(ctx);
  const finishTurn = (g: Row) => { coins.settle(g); save(); emit(g); scheduleBot(g); };
  function scheduleBot(g: Row) {
    if (g.status !== 'playing' || !g.bots?.[g.turn] || timers.has(g.id)) return;
    timers.add(g.id);
    const t = setTimeout(() => {
      timers.delete(g.id); if (g.status !== 'playing' || !g.bots?.[g.turn]) return;
      if (g.phase === 'roll') { const moves = doRoll(g, roll(), state.users); save(); emit(g); if (moves.length) { timers.add(g.id); const t2 = setTimeout(() => { timers.delete(g.id); if (g.phase === 'move' && g.bots?.[g.turn]) { doMove(g, botChoice(g, g.turn, legalMoves(g, g.turn, g.dice)), state.users); } finishTurn(g); }, 900); t2.unref?.(); } else scheduleBot(g); }
      else if (g.phase === 'move') { doMove(g, botChoice(g, g.turn, legalMoves(g, g.turn, g.dice)), state.users); finishTurn(g); }
    }, 1100);
    t.unref?.();
  }
  for (const g of state.games) if (g.type === 'ludo') scheduleBot(g);
  /** Hands out colours and tokens and starts the turns (host's Start button, or a quick match). */
  function startGame(g: Row) {
    const set = COLOR_SETS[g.playerIds.length];
    g.playerIds.forEach((id: string, i: number) => { g.colors[id] = set[i]; g.tokens[id] = [-1, -1, -1, -1]; });
    g.status = 'playing'; g.phase = 'roll'; g.turn = g.playerIds[0]; g.log = ['Game started. Roll a 6 to bring a token out.'];
    finishTurn(g);
  }

  route('post', '/games/ludo', (req: any, u: Row) => {
    const { roomId, stake } = z.object({ roomId: z.string(), stake: coins.stakeSchema }).parse(req.body); member(room(roomId), u);
    const open = state.games.filter((x: Row) => x.type === 'ludo' && x.roomId === roomId && (x.status === 'waiting' || x.status === 'playing')).at(-1);
    if (open) return gameView(open); // one Ludo table per room: join the open one instead of starting a second
    const g: Row = { id: uid(), type: 'ludo', roomId, hostId: u.id, playerIds: [u.id], bots: {}, colors: {}, tokens: {}, forfeited: [], turn: null, dice: null, sixes: 0, phase: 'lobby', status: 'waiting', winnerId: null, log: [], stake, paid: [], skins: { [u.id]: skinOf(u) }, createdAt: now() };
    coins.charge(g, u); state.games.push(g);
    // Room-wide announcement so everyone in the room can take a Ludo seat.
    const fee = stake ? ` Entry is ${stake} coins.` : '';
    const m = { id: uid(), roomId, fromId: 'system', system: true, kind: 'ludo-open', gameId: g.id, author: { id: 'system', name: 'Party App', photo: '' }, text: `${u.name} opened a Ludo table.${fee} Seats are filling up, tap to join!`, createdAt: now() };
    state.messages?.push(m); io.to('room:' + roomId).emit('room:message', m);
    save(); emit(g); return gameView(g);
  });
  route('post', '/games/:id/ludo-join', (req: any, u: Row) => {
    const g = find(req.params.id); member(room(g.roomId), u);
    if (g.playerIds.includes(u.id)) return gameView(g);
    if (g.status !== 'waiting') fail(409, 'GAME_STARTED', 'Game already started'); if (g.playerIds.length >= 4) fail(409, 'GAME_FULL', 'Game is full');
    coins.charge(g, u); g.playerIds.push(u.id); unwatch(g, u.id); (g.skins ??= {})[u.id] = skinOf(u); save(); emit(g); return gameView(g);
  });
  // Leaving a seat. In the lobby the entry fee comes back (if nobody is left, the table closes and everyone is refunded).
  // In a running game it counts as a loss; when one player is left they win and the pot is paid out in finishTurn.
  function leaveSeat(g: Row, id: string) {
    const lobby = g.status === 'waiting';
    if (g.mics?.[id]) g.mics[id] = false;
    if (forfeit(g, id, state.users) === 'none') return false;
    if (lobby) { coins.refund(g, id); delete g.skins?.[id]; if (g.cancelled) for (const p of [...(g.paid || [])]) coins.refund(g, p); }
    finishTurn(g); return true;
  }
  const leaveRoute = (req: any, u: Row) => { const g = find(req.params.id); leaveSeat(g, u.id); return gameView(g); };
  route('post', '/games/:id/ludo-leave', leaveRoute);
  route('post', '/games/:id/ludo-quit', leaveRoute); // older app builds call this name
  // Room members who are not playing can sit and watch. They show in the audience row of the table.
  const unwatch = (g: Row, id: string) => { const before = (g.watchers || []).length; g.watchers = (g.watchers || []).filter((w: Row) => w.id !== id); return g.watchers.length !== before; };
  route('post', '/games/:id/ludo-watch', (req: any, u: Row) => {
    const g = find(req.params.id); member(room(g.roomId), u);
    if (g.playerIds.includes(u.id) && !g.forfeited?.includes(u.id)) { if (unwatch(g, u.id)) { save(); emit(g); } return gameView(g); }
    if (!(g.watchers || []).some((w: Row) => w.id === u.id)) { g.watchers = [...(g.watchers || []), { id: u.id, name: u.name, photo: u.photo || '' }].slice(-60); save(); emit(g); }
    return gameView(g);
  });
  route('post', '/games/:id/ludo-unwatch', (req: any, u: Row) => { const g = find(req.params.id); if (unwatch(g, u.id)) { save(); emit(g); } return gameView(g); });
  // A player's voice mic on the table. Everyone sees whose mic is open.
  route('post', '/games/:id/ludo-mic', (req: any, u: Row) => {
    const { on } = z.object({ on: z.boolean() }).parse(req.body); const g = find(req.params.id); member(room(g.roomId), u);
    if (!g.playerIds.includes(u.id) || g.forfeited?.includes(u.id)) fail(403, 'PLAYERS_ONLY', 'Only players at the table can talk');
    g.mics = { ...(g.mics || {}), [u.id]: on }; save(); emit(g); return gameView(g);
  });
  route('post', '/games/:id/ludo-bot', (req: any, u: Row) => {
    const g = find(req.params.id); if (g.hostId !== u.id) fail(403, 'HOST_ONLY', 'Only the game host can add computer players');
    if (g.status !== 'waiting') fail(409, 'GAME_STARTED', 'Game already started'); if (g.playerIds.length >= 4) fail(409, 'GAME_FULL', 'Game is full');
    if (g.stake) fail(409, 'NO_BOTS_IN_COIN_GAME', 'Computer players can only join free games');
    const id = 'bot-' + uid().slice(0, 8); const n = Object.keys(g.bots).length + 1;
    g.bots[id] = { id, name: `Computer ${n}`, photo: '', level: 1, bot: true }; g.playerIds.push(id); save(); emit(g); return gameView(g);
  });
  route('post', '/games/:id/ludo-start', (req: any, u: Row) => {
    const g = find(req.params.id); if (g.hostId !== u.id) fail(403, 'HOST_ONLY', 'Only the game host can start');
    if (g.status !== 'waiting') fail(409, 'GAME_STARTED', 'Game already started'); if (g.playerIds.length < 2) fail(409, 'NEED_PLAYERS', 'Need at least 2 players');
    startGame(g); return gameView(g);
  });
  route('post', '/games/:id/roll', (req: any, u: Row) => {
    const g = find(req.params.id); member(room(g.roomId), u);
    if (g.status !== 'playing' || g.turn !== u.id) fail(409, 'INVALID_TURN', 'Wait for your turn'); if (g.phase !== 'roll') fail(409, 'MOVE_FIRST', 'Move a token first');
    const moves = doRoll(g, roll(), state.users);
    if (moves.length === 1) doMove(g, moves[0], state.users);
    finishTurn(g); return gameView(g);
  });
  route('post', '/games/:id/ludo-move', (req: any, u: Row) => {
    const { token } = z.object({ token: z.number().int().min(0).max(3) }).parse(req.body); const g = find(req.params.id); member(room(g.roomId), u);
    if (g.status !== 'playing' || g.turn !== u.id) fail(409, 'INVALID_TURN', 'Wait for your turn'); if (g.phase !== 'move') fail(409, 'ROLL_FIRST', 'Roll the dice first');
    if (!legalMoves(g, u.id, g.dice).includes(token)) fail(409, 'ILLEGAL_MOVE', 'That token cannot move');
    doMove(g, token, state.users); finishTurn(g); return gameView(g);
  });

  // Invites to a table, and quick matches with new people (see ludo-match.ts).
  registerLudoMatch(ctx, { find, emit, coins, startGame, unwatch });

  /** Called when someone leaves or is removed from a room: their open Ludo seat there is given up. */
  return {
    /** True when this user has a live seat at an open Ludo table in the room (they may use the voice mic). */
    canTalk(roomId: string, userId: string) {
      return state.games.some((g: Row) => g.type === 'ludo' && g.roomId === roomId && (g.status === 'waiting' || g.status === 'playing') && g.playerIds.includes(userId) && !g.forfeited?.includes(userId));
    },
    leaveRoom(roomId: string, userId: string) {
      for (const g of state.games) if (g.type === 'ludo' && g.roomId === roomId) { const watched = unwatch(g, userId); if (!leaveSeat(g, userId) && watched) { save(); emit(g); } }
    },
  };
}
