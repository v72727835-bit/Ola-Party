// Coins around Ludo: entry fee from the wallet, payout to the winner, win streak, and Ludo props (dice / token skins).
import { z } from 'zod';
type Row = Record<string, any>;

/** Entry fees a host can pick. 0 = free game. */
export const LUDO_STAKES = [0, 50, 100, 500, 1000] as const;
/** Share of the pot kept by the app (percent). The rest goes to the winner. */
export const LUDO_FEE_PERCENT = 10;
/** From this many wins in a row, each coin-game win pays an extra bonus. */
export const STREAK_BONUS_FROM = 3;
/** Streak bonus as a percent of the entry fee. Kept below the app's cut so two friends can't farm coins. */
export const STREAK_BONUS_PERCENT = 10;

export type LudoProp = { id: string; slot: 'dice' | 'token'; name: string; price: number; look: Row };
/** Our own skins. The classic ones are free and owned by everyone. */
export const LUDO_PROPS: LudoProp[] = [
  { id: 'dice-classic', slot: 'dice', name: 'Classic dice', price: 0, look: { face: '#FFFFFF', pip: '#1D1238', accent: '#E5484D', border: '#E4E0EE' } },
  { id: 'dice-midnight', slot: 'dice', name: 'Midnight dice', price: 300, look: { face: '#1D1238', pip: '#FFFFFF', accent: '#FFC23C', border: '#3B1E7A' } },
  { id: 'dice-mango', slot: 'dice', name: 'Mango dice', price: 500, look: { face: '#FFC23C', pip: '#5A2A00', accent: '#E5484D', border: '#F59E0B' } },
  { id: 'dice-mint', slot: 'dice', name: 'Mint dice', price: 800, look: { face: '#CFFAEA', pip: '#065F46', accent: '#7C3AED', border: '#34D399' } },
  { id: 'token-classic', slot: 'token', name: 'Classic token', price: 0, look: { icon: null, ring: '#FFFFFF' } },
  { id: 'token-star', slot: 'token', name: 'Star token', price: 400, look: { icon: 'star', ring: '#FFF3B0' } },
  { id: 'token-heart', slot: 'token', name: 'Heart token', price: 600, look: { icon: 'heart', ring: '#FFD1E1' } },
  { id: 'token-crown', slot: 'token', name: 'Crown token', price: 1200, look: { icon: 'crown', ring: '#FFC23C' } },
];
const DEFAULTS = { dice: 'dice-classic', token: 'token-classic' };

export const propsOf = (u: Row) => { u.ludoProps ??= { owned: [], dice: DEFAULTS.dice, token: DEFAULTS.token }; return u.ludoProps as { owned: string[]; dice: string; token: string }; };
export const skinOf = (u?: Row | null) => { const p = u?.ludoProps; return { dice: p?.dice || DEFAULTS.dice, token: p?.token || DEFAULTS.token }; };
export const statsOf = (u: Row) => { u.ludoStats ??= { played: 0, wins: 0, streak: 0, bestStreak: 0, coinsWon: 0 }; return u.ludoStats as Row; };
const owns = (u: Row, id: string) => LUDO_PROPS.find(p => p.id === id)?.price === 0 || propsOf(u).owned.includes(id);

/** Pot for a game: entry fee times the people who paid. */
export const potOf = (g: Row) => (g.stake || 0) * (g.paid || []).length;
/** What the winner takes from a pot after the app's cut. */
export const prizeOf = (pot: number) => pot - Math.floor((pot * LUDO_FEE_PERCENT) / 100);
/** Extra coins for a win that makes the streak `streak` long in a game with entry fee `stake`. */
export const streakBonus = (streak: number, stake: number) => (stake > 0 && streak >= STREAK_BONUS_FROM ? Math.floor((stake * STREAK_BONUS_PERCENT) / 100) : 0);

export function ludoCoins(ctx: Row) {
  const { route, state, save, uid, now, fail, io } = ctx;
  const userOf = (id: string) => state.users.find((x: Row) => x.id === id);
  const wallet = (u: Row) => io.to('user:' + u.id).emit('wallet:updated', { coins: u.coins, diamonds: u.diamonds });
  const ledger = (row: Row) => state.ledger.push({ id: uid(), createdAt: now(), ...row });

  /** Takes the entry fee from `u` for game `g`. Throws when the wallet is short. */
  function charge(g: Row, u: Row) {
    if (!g.stake || (g.paid ??= []).includes(u.id)) return;
    if ((u.coins || 0) < g.stake) fail(409, 'INSUFFICIENT_COINS', `Entry fee is ${g.stake} coins. Add coins to your wallet first.`);
    u.coins -= g.stake; g.paid.push(u.id);
    ledger({ fromId: u.id, type: 'ludo-entry', amount: g.stake, gameId: g.id, roomId: g.roomId }); wallet(u);
  }
  /** Gives the entry fee back (game cancelled before start, or player left the lobby). */
  function refund(g: Row, id: string) {
    if (!g.stake || !(g.paid || []).includes(id)) return;
    g.paid = g.paid.filter((x: string) => x !== id); const u = userOf(id); if (!u) return;
    u.coins += g.stake; ledger({ fromId: 'system', recipientId: id, type: 'ludo-refund', amount: g.stake, gameId: g.id }); wallet(u);
  }
  /** Pays the winner and updates every human player's stats once the game is over. Safe to call more than once. */
  function settle(g: Row) {
    if (g.status !== 'finished' || g.settled) return;
    g.settled = true;
    if (g.cancelled) return; // closed before it started: fees were already refunded
    const humans = (g.playerIds as string[]).filter(id => !g.bots?.[id]);
    const pot = potOf(g); const prize = prizeOf(pot);
    // Streaks only count when at least two people played, so beating computer players can't build one.
    const ranked = humans.length >= 2;
    g.result = { pot, prize, fee: pot - prize, bonus: 0, streak: 0 };
    for (const id of humans) {
      const u = userOf(id); if (!u) continue; const st = statsOf(u); st.played += 1;
      if (id === g.winnerId) {
        st.wins += 1;
        if (ranked) { st.streak += 1; st.bestStreak = Math.max(st.bestStreak, st.streak); }
        const bonus = ranked ? streakBonus(st.streak, g.stake || 0) : 0;
        if (prize) { u.coins += prize; ledger({ fromId: 'system', recipientId: id, type: 'ludo-win', amount: prize, gameId: g.id, roomId: g.roomId }); }
        if (bonus) { u.coins += bonus; ledger({ fromId: 'system', recipientId: id, type: 'ludo-streak-bonus', amount: bonus, streak: st.streak, gameId: g.id }); }
        st.coinsWon += prize + bonus; g.result.bonus = bonus; g.result.streak = st.streak;
        if (prize || bonus) wallet(u);
      } else if (ranked) st.streak = 0;
    }
  }

  route('get', '/ludo/me', (_: any, u: Row) => ({ coins: u.coins, stakes: LUDO_STAKES, feePercent: LUDO_FEE_PERCENT, streakBonusFrom: STREAK_BONUS_FROM, streakBonusPercent: STREAK_BONUS_PERCENT, stats: statsOf(u), ...propsView(u) }));
  const propsView = (u: Row) => { const p = propsOf(u); return { equipped: { dice: p.dice, token: p.token }, props: LUDO_PROPS.map(x => ({ ...x, owned: owns(u, x.id), equipped: p[x.slot] === x.id })) }; };
  const prop = (id: string): LudoProp => LUDO_PROPS.find(p => p.id === id) || fail(404, 'NOT_FOUND', 'Item not found');
  route('get', '/ludo/props', (_: any, u: Row) => ({ coins: u.coins, ...propsView(u) }));
  route('post', '/ludo/props/:id/buy', (req: any, u: Row) => {
    const p = prop(req.params.id); if (owns(u, p.id)) fail(409, 'ALREADY_OWNED', 'You already own this');
    if ((u.coins || 0) < p.price) fail(409, 'INSUFFICIENT_COINS', 'Not enough coins');
    u.coins -= p.price; propsOf(u).owned.push(p.id); propsOf(u)[p.slot] = p.id;
    ledger({ fromId: u.id, type: 'ludo-prop', amount: p.price, itemId: p.id, itemName: p.name }); save(); wallet(u);
    return { coins: u.coins, ...propsView(u) };
  });
  route('post', '/ludo/props/:id/equip', (req: any, u: Row) => {
    const p = prop(req.params.id); if (!owns(u, p.id)) fail(403, 'NOT_OWNED', 'Buy this first');
    propsOf(u)[p.slot] = p.id; save(); return { coins: u.coins, ...propsView(u) };
  });

  const stakeSchema = z.number().int().refine(n => (LUDO_STAKES as readonly number[]).includes(n), 'Pick one of the listed entry fees').default(0);
  return { charge, refund, settle, stakeSchema };
}
