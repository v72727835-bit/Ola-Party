// Ludo with coins: pick an entry fee, see your streak, buy dice/token skins, and the coin parts of the Ludo game screen.
import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { s } from '../styles';
import { c } from '../theme';
import { Item } from '../types';
import { Coin } from '../components/ui';
import { Dice, Pawn, TABLE } from '../games/Ludo';
import type { AppCtx } from '../state/context';

/** Winner's share of a pot after the app's cut (same rule as the API). */
const prize = (pot: number, feePercent = 10) => pot - Math.floor((pot * feePercent) / 100);

/** Button for the game screens: walnut ink instead of the app's pink gradient, so the table reads as one object. */
export function TableButton({ title, onPress, disabled = false, quiet = false, small = false }: { title: string; onPress: () => void; disabled?: boolean; quiet?: boolean; small?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ minHeight: small ? 36 : 50, minWidth: small ? 84 : undefined, borderRadius: small ? 10 : 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, backgroundColor: quiet ? 'transparent' : TABLE.ink, borderWidth: quiet ? 1.5 : 0, borderColor: '#CDBFAE', opacity: disabled ? .4 : pressed ? .85 : 1, transform: [{ translateY: pressed ? 1 : 0 }] })}><Text style={{ fontSize: small ? 14 : 16, fontWeight: '800', color: quiet ? TABLE.ink : '#FFF6E6' }}>{title}</Text></Pressable>;
}

/** Runs a game action without the app-wide busy bar, so the board doesn't jump on every roll or move. */
let inFlight = false;
export const gameAct = (ctx: AppCtx, fn: () => Promise<void>) => { if (inFlight) return; inFlight = true; ctx.setError(''); fn().catch((e: any) => ctx.setError(e?.message || 'Something went wrong. Try again.')).finally(() => { inFlight = false; }); };

/** Loads wallet, streak and skins, then opens the Ludo setup page. */
export const openLudoSetup = (ctx: AppCtx) => ctx.act(async () => { ctx.setLudoMe(await ctx.api('/ludo/me')); ctx.navigate('ludo-setup'); });
const openLudoShop = (ctx: AppCtx) => ctx.act(async () => { const data = await ctx.api('/ludo/me'); ctx.setLudoMe(data); ctx.navigate('ludo-props'); });

function StatsRow({ stats }: { stats: Item }) {
  const cells: [string, number][] = [['Played', stats.played ?? 0], ['Won', stats.wins ?? 0], ['Streak', stats.streak ?? 0], ['Best', stats.bestStreak ?? 0]];
  return <View style={{ flexDirection: 'row' }}>{cells.map(([k, v], i) => <View key={k} style={{ flex: 1, alignItems: 'center', paddingVertical: 4, borderLeftWidth: i ? 1 : 0, borderColor: c.line }}><Text style={{ fontSize: 24, fontWeight: '800', color: TABLE.ink, fontVariant: ['tabular-nums'] }}>{v}</Text><Text style={s.tiny}>{k}</Text></View>)}</View>;
}

export function renderLudoSetup(ctx: AppCtx) {
  const { act, api, busy, ludoMe, ludoStake, navigate, page, room, setGame, setLudoStake } = ctx;
  if (page !== 'ludo-setup') return null;
  const me = ludoMe || {}; const stats = me.stats || {}; const stakes: number[] = me.stakes || [0, 50, 100, 500, 1000];
  const coins = me.coins ?? 0; const short = ludoStake > coins; const streak = stats.streak || 0; const from = me.streakBonusFrom ?? 3; const fee = me.feePercent ?? 10;
  return <View style={s.form}>
    <View style={[s.card, { gap: 10, marginBottom: 0 }]}>
      <StatsRow stats={stats} />
      <View style={[s.row, { gap: 6, borderTopWidth: 1, borderColor: c.line, paddingTop: 10 }]}><MaterialCommunityIcons name="fire" size={18} color={streak ? '#D9480F' : c.faint} /><Text style={[s.small, { flex: 1 }]}>{streak >= from ? `You're on a ${streak}-game streak. Every coin game you win now pays a ${me.streakBonusPercent ?? 10}% bonus on the entry fee.` : `Win ${from} games in a row against friends to start earning a streak bonus.`}</Text></View>
    </View>
    <View style={[s.row, { justifyContent: 'space-between', marginTop: 4 }]}><Text style={s.label}>Entry fee</Text><View style={s.row}><Text style={s.tiny}>Balance</Text><Coin n={coins} /></View></View>
    <View style={[s.row, { flexWrap: 'wrap', gap: 8 }]}>{stakes.map(n => { const on = n === ludoStake; return <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={n ? `${n} coins entry` : 'Free game'} onPress={() => setLudoStake(n)} style={{ width: '31.8%', paddingVertical: 12, borderRadius: 12, alignItems: 'center', gap: 3, backgroundColor: on ? TABLE.wood : 'white', borderWidth: 1.5, borderColor: on ? TABLE.wood : c.line }}><Text style={{ fontSize: 18, fontWeight: '800', color: on ? 'white' : TABLE.ink, fontVariant: ['tabular-nums'] }}>{n || 'Free'}</Text><Text style={{ fontSize: 12, color: on ? '#F0D9B8' : c.faint }}>{n ? `win up to ${prize(n * 4, fee)}` : 'no entry fee'}</Text></Pressable>; })}</View>
    <Text style={s.small}>{ludoStake ? `Each player pays ${ludoStake} coins to sit down. The winner takes the pot minus a ${fee}% fee: ${prize(ludoStake * 2, fee)} with 2 players, ${prize(ludoStake * 4, fee)} with 4. Leave before the game starts and you get your coins back. Leave during the game and it counts as a loss.` : 'No coins needed. You can fill empty seats with computer players.'}</Text>
    {short && <Text style={[s.small, { color: c.red }]}>You need {ludoStake - coins} more coins for this table. Pick a lower entry fee or top up your wallet.</Text>}
    <TableButton title={ludoStake ? `Open table for ${ludoStake} coins` : 'Open free table'} disabled={busy || !room || short} onPress={() => act(async () => { setGame(await api('/games/ludo', 'POST', { roomId: room?.id, stake: ludoStake })); navigate('game'); })} />
    <Pressable accessibilityRole="button" onPress={() => openLudoShop(ctx)} style={[s.card, s.row, { gap: 12, marginTop: 4 }]}><Dice value={5} size={42} skin={me.equipped?.dice} /><Pawn color="red" size={30} skin={me.equipped?.token} /><View style={{ flex: 1 }}><Text style={s.cardTitle}>Dice and tokens</Text><Text style={s.small}>Change how your pieces look</Text></View><MaterialCommunityIcons name="chevron-right" size={24} color={c.faint} /></Pressable>
  </View>;
}

export function renderLudoProps(ctx: AppCtx) {
  const { act, api, busy, ludoMe, page, refresh, setLudoMe } = ctx;
  if (page !== 'ludo-props') return null;
  const props: Item[] = ludoMe?.props || [];
  const tap = (p: Item) => act(async () => { const data = await api(`/ludo/props/${p.id}/${p.owned ? 'equip' : 'buy'}`, 'POST', {}); setLudoMe((prev: Item | null) => ({ ...(prev || {}), ...data })); if (!p.owned) await refresh(); });
  const section = (slot: string, title: string) => <><Text style={[s.sectionTitle, { marginTop: 8, marginBottom: 8 }]}>{title}</Text><View style={s.listCard}>{props.filter(p => p.slot === slot).map((p, k, all) => <View key={p.id} style={[s.msgRow, k === all.length - 1 && { borderBottomWidth: 0 }]}>
    {slot === 'dice' ? <Dice value={6} size={44} skin={p.id} /> : <View style={{ flexDirection: 'row', width: 56 }}>{['red', 'blue'].map((col, i) => <View key={col} style={{ marginLeft: i ? -12 : 0 }}><Pawn color={col} skin={p.id} size={34} /></View>)}</View>}
    <View style={{ flex: 1, gap: 3 }}><Text style={s.menuText}>{p.name}</Text>{p.price ? <Coin n={p.price} size={13} /> : <Text style={s.tiny}>Free</Text>}</View>
    {p.equipped ? <View style={[s.row, { gap: 4 }]}><MaterialCommunityIcons name="check-circle" size={18} color={c.teal} /><Text style={[s.small, { color: c.teal, fontWeight: '800' }]}>In use</Text></View> : <TableButton small quiet={p.owned} title={p.owned ? 'Use' : 'Buy'} disabled={busy || (!p.owned && (ludoMe?.coins ?? 0) < p.price)} onPress={() => tap(p)} />}
  </View>)}</View></>;
  return <><View style={[s.row, { justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }]}><Text style={[s.bodyMuted, { flex: 1 }]}>Everyone at your table sees the dice and tokens you pick.</Text><Coin n={ludoMe?.coins ?? 0} /></View>{section('dice', 'Dice')}{section('token', 'Tokens')}</>;
}

/** Entry fee / pot strip on the Ludo lobby and board. Nothing for free games. */
export function ludoPotStrip(game: Item) {
  if (!game?.stake) return null;
  const pot = game.result?.pot ?? game.stake * (game.paid?.length || 0);
  return <View style={[s.row, { justifyContent: 'space-between', backgroundColor: 'white', borderRadius: 12, borderWidth: 1, borderColor: c.line, paddingHorizontal: 14, paddingVertical: 10 }]}><View style={[s.row, { gap: 6 }]}><Text style={s.small}>Entry</Text><Coin n={game.stake} /></View><View style={[s.row, { gap: 6 }]}><Text style={s.small}>Pot</Text><Coin n={pot} /></View></View>;
}

/** Coins and streak shown when a Ludo game ends. */
export function ludoResultCard(ctx: AppCtx) {
  const { game, user } = ctx;
  if (game?.status === 'cancelled') return <View style={[s.card, { marginBottom: 0, borderWidth: 1, borderColor: c.line }]}><Text style={s.small}>The host closed this table.{game.stake ? ' Every entry fee has been returned.' : ''}</Text></View>;
  if (!game || game.status !== 'finished' || !game.result) return null;
  const won = game.winnerId === user?.id; const r = game.result;
  if (!won && !game.stake) return null;
  const amount = won ? (r.prize || 0) + (r.bonus || 0) : game.stake;
  return <View style={[s.card, s.row, { gap: 14, marginBottom: 0, borderWidth: 1, borderColor: won ? '#F1D48A' : c.line }]}>
    <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: won ? '#FCEFC7' : '#F1EFF5', alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={won ? 'trophy-variant' : 'dice-multiple-outline'} size={26} color={won ? '#B7791F' : c.muted} /></View>
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={{ fontSize: 22, fontWeight: '800', color: won ? '#1F7A45' : c.red, fontVariant: ['tabular-nums'] }}>{amount ? `${won ? '+' : '−'}${amount} coins` : 'You won'}</Text>
      <Text style={s.small}>{won ? (r.bonus ? `Includes a ${r.bonus}-coin streak bonus. ${r.streak} wins in a row.` : r.streak > 0 ? `${r.streak} ${r.streak === 1 ? 'win' : 'wins'} in a row` : 'Wins against computer players don\'t count toward your streak.') : 'Your streak resets. Better luck next game.'}</Text>
    </View>
  </View>;
}

/** Leave the lobby (fee refunded) or open the leave dialog during a game. */
export function ludoLeaveButton(ctx: AppCtx) {
  const { act, api, busy, game, setGame, user, navigate, setLudoQuitAsk } = ctx;
  if (!game || !game.playerIds?.includes(user?.id) || (game.out || []).includes(user?.id)) return null;
  const host = game.hostId === user?.id;
  if (game.status === 'waiting') return <TableButton quiet title={host ? 'Close table' : 'Leave table'} disabled={busy} onPress={() => act(async () => { await api(`/games/${game.id}/ludo-leave`, 'POST', {}); setGame(null); navigate('games'); })} />;
  if (game.status !== 'playing') return null;
  return <Pressable accessibilityRole="button" onPress={() => setLudoQuitAsk(true)}><Text style={[s.small, { textAlign: 'center', color: c.red, fontWeight: '800', paddingVertical: 8 }]}>Leave game</Text></Pressable>;
}

/** Shown when someone presses Back (or Leave) while their game is still running. */
export function renderLeaveGameDialog(ctx: AppCtx) {
  const { api, game, ludoQuitAsk, page, plainBack, setGame, setLudoQuitAsk } = ctx;
  if (page !== 'game' || !game || !ludoQuitAsk) return null;
  const ludo = game.type === 'ludo';
  const close = () => setLudoQuitAsk(false);
  const leave = () => gameAct(ctx, async () => { if (ludo && game.status === 'playing') setGame(await api(`/games/${game.id}/ludo-quit`, 'POST', {})); setLudoQuitAsk(false); plainBack(); });
  return <Modal transparent animationType="fade" visible onRequestClose={close}>
    <Pressable accessibilityLabel="Keep playing" onPress={close} style={{ flex: 1, backgroundColor: 'rgba(20,12,6,.55)', justifyContent: 'center', padding: 24 }}>
      <Pressable style={{ backgroundColor: 'white', borderRadius: 18, padding: 20, gap: 12, maxWidth: 420, width: '100%', alignSelf: 'center' }}>
        <Text style={{ fontSize: 20, fontWeight: '800', color: TABLE.ink }}>Leave this game?</Text>
        <Text style={s.small}>{ludo ? `The game isn't finished yet. If you leave now, it counts as a loss${game.stake ? ` and your ${game.stake}-coin entry fee stays in the pot` : ''}.` : 'The game isn\'t finished yet. The other players will be left waiting for your move.'}</Text>
        <View style={{ gap: 8, marginTop: 4 }}><TableButton title="Keep playing" onPress={close} /><TableButton quiet title={ludo ? 'Leave and take the loss' : 'Leave game'} onPress={leave} /></View>
      </Pressable>
    </Pressable>
  </Modal>;
}
