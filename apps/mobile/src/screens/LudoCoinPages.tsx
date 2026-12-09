// Ludo with coins: pick an entry fee, see your streak, buy dice/token skins, and the coin parts of the Ludo game screen.
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { s } from '../styles';
import { c } from '../theme';
import { Item } from '../types';
import { Coin } from '../components/ui';
import { Dice, Pawn, TABLE } from '../games/Ludo';
import type { AppCtx } from '../state/context';

/** Winner's share of a pot after the app's cut (same rule as the API). */
const prize = (pot: number, feePercent = 10) => pot - Math.floor((pot * feePercent) / 100);

/** Button for the Ludo screens: walnut ink instead of the app's pink gradient, so the table reads as one object. */
export function TableButton({ title, onPress, disabled = false, quiet = false, small = false }: { title: string; onPress: () => void; disabled?: boolean; quiet?: boolean; small?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ minHeight: small ? 36 : 50, minWidth: small ? 84 : undefined, borderRadius: small ? 10 : 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, backgroundColor: quiet ? 'transparent' : TABLE.ink, borderWidth: quiet ? 1.5 : 0, borderColor: '#CDBFAE', opacity: disabled ? .4 : pressed ? .85 : 1, transform: [{ translateY: pressed ? 1 : 0 }] })}><Text style={{ fontSize: small ? 14 : 16, fontWeight: '800', color: quiet ? TABLE.ink : '#FFF6E6' }}>{title}</Text></Pressable>;
}

/** Loads wallet, streak and skins, then opens the Ludo setup page. */
export const openLudoSetup = (ctx: AppCtx) => ctx.act(async () => { ctx.setLudoMe(await ctx.api('/ludo/me')); ctx.navigate('ludo-setup'); });
const openLudoShop = (ctx: AppCtx) => ctx.act(async () => { const data = await ctx.api('/ludo/me'); ctx.setLudoMe(data); ctx.navigate('ludo-props'); });

export const TokenPreview = ({ color = 'red', skin, size = 34 }: { color?: string; skin?: string; size?: number }) => <Pawn color={color} size={size} skin={skin} />;

function StatsRow({ stats }: { stats: Item }) {
  const cells: [string, number][] = [['Khele', stats.played ?? 0], ['Jeete', stats.wins ?? 0], ['Lagatar', stats.streak ?? 0], ['Best', stats.bestStreak ?? 0]];
  return <View style={{ flexDirection: 'row' }}>{cells.map(([k, v], i) => <View key={k} style={{ flex: 1, alignItems: 'center', paddingVertical: 4, borderLeftWidth: i ? 1 : 0, borderColor: c.line }}><Text style={{ fontSize: 24, fontWeight: '800', color: TABLE.ink, fontVariant: ['tabular-nums'] }}>{v}</Text><Text style={s.tiny}>{k}</Text></View>)}</View>;
}

export function renderLudoSetup(ctx: AppCtx) {
  const { act, api, busy, ludoMe, ludoStake, navigate, page, room, setGame, setLudoStake } = ctx;
  if (page !== 'ludo-setup') return null;
  const me = ludoMe || {}; const stats = me.stats || {}; const stakes: number[] = me.stakes || [0, 50, 100, 500, 1000];
  const coins = me.coins ?? 0; const short = ludoStake > coins; const streak = stats.streak || 0; const from = me.streakBonusFrom ?? 3;
  return <View style={s.form}>
    <View style={[s.card, { gap: 10, marginBottom: 0 }]}>
      <StatsRow stats={stats} />
      <View style={[s.row, { gap: 6, borderTopWidth: 1, borderColor: c.line, paddingTop: 10 }]}><MaterialCommunityIcons name="fire" size={18} color={streak ? '#D9480F' : c.faint} /><Text style={[s.small, { flex: 1 }]}>{streak >= from ? `${streak} jeet lagatar. Har coin game jeetne par entry ka ${me.streakBonusPercent ?? 10}% bonus milega.` : `Doston ke saath ${from} game lagatar jeeto. Uske baad har coin wali jeet pe bonus milega.`}</Text></View>
    </View>
    <View style={[s.row, { justifyContent: 'space-between', marginTop: 4 }]}><Text style={s.label}>Entry fee</Text><View style={s.row}><Text style={s.tiny}>Wallet</Text><Coin n={coins} /></View></View>
    <View style={[s.row, { flexWrap: 'wrap', gap: 8 }]}>{stakes.map(n => { const on = n === ludoStake; return <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={n ? `${n} coins entry` : 'Free game'} onPress={() => setLudoStake(n)} style={{ width: '31.8%', paddingVertical: 12, borderRadius: 12, alignItems: 'center', gap: 3, backgroundColor: on ? TABLE.wood : 'white', borderWidth: 1.5, borderColor: on ? TABLE.wood : c.line }}>{n ? <Text style={{ fontSize: 18, fontWeight: '800', color: on ? 'white' : TABLE.ink, fontVariant: ['tabular-nums'] }}>{n}</Text> : <Text style={{ fontSize: 18, fontWeight: '800', color: on ? 'white' : TABLE.ink }}>Free</Text>}<Text style={{ fontSize: 12, color: on ? '#F0D9B8' : c.faint }}>{n ? `jeeto ${prize(n * 2, me.feePercent)} tak` : 'koi fee nahi'}</Text></Pressable>; })}</View>
    <Text style={s.small}>{ludoStake ? `Har player ${ludoStake} coins dega. Jeetne wale ko pot milega, ${me.feePercent ?? 10}% app fee kaat ke: 2 players me ${prize(ludoStake * 2, me.feePercent)}, 4 players me ${prize(ludoStake * 4, me.feePercent)}. Game shuru hone se pehle chhodo to coins wapas. Beech me chhodo to haar.` : 'Free game me coins nahi lagte. Computer player bhi bitha sakte ho.'}</Text>
    {short && <Text style={[s.small, { color: c.red }]}>Wallet me {ludoStake} coins nahi hain. Chhoti entry chuno ya coins add karo.</Text>}
    <TableButton title={ludoStake ? `Table lagao (${ludoStake} coins)` : 'Free table lagao'} disabled={busy || !room || short} onPress={() => act(async () => { setGame(await api('/games/ludo', 'POST', { roomId: room?.id, stake: ludoStake })); navigate('game'); })} />
    <Pressable accessibilityRole="button" onPress={() => openLudoShop(ctx)} style={[s.card, s.row, { gap: 12, marginTop: 4 }]}><Dice value={5} size={42} skin={me.equipped?.dice} /><Pawn color="red" size={30} skin={me.equipped?.token} /><View style={{ flex: 1 }}><Text style={s.cardTitle}>Dice aur goti badlo</Text><Text style={s.small}>Ludo shop</Text></View><MaterialCommunityIcons name="chevron-right" size={24} color={c.faint} /></Pressable>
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
    {p.equipped ? <View style={[s.row, { gap: 4 }]}><MaterialCommunityIcons name="check-circle" size={18} color={c.teal} /><Text style={[s.small, { color: c.teal, fontWeight: '800' }]}>Laga hai</Text></View> : <TableButton small quiet={p.owned} title={p.owned ? 'Lagao' : 'Kharido'} disabled={busy || (!p.owned && (ludoMe?.coins ?? 0) < p.price)} onPress={() => tap(p)} />}
  </View>)}</View></>;
  return <><View style={[s.row, { justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }]}><Text style={[s.bodyMuted, { flex: 1 }]}>Jo lagaoge, table pe baithe sab log wahi dekhenge.</Text><Coin n={ludoMe?.coins ?? 0} /></View>{section('dice', 'Dice')}{section('token', 'Goti')}</>;
}

/** Entry fee / pot strip on the Ludo lobby and board. Nothing for free games. */
export function ludoPotStrip(game: Item) {
  if (!game?.stake) return null;
  const pot = game.result?.pot ?? game.stake * (game.paid?.length || 0);
  return <View style={[s.row, { justifyContent: 'space-between', backgroundColor: 'white', borderRadius: 12, borderWidth: 1, borderColor: c.line, paddingHorizontal: 14, paddingVertical: 10 }]}><View style={[s.row, { gap: 6 }]}><Text style={s.small}>Entry</Text><Coin n={game.stake} /></View><View style={[s.row, { gap: 6 }]}><Text style={s.small}>{game.status === 'finished' ? 'Pot tha' : 'Pot'}</Text><Coin n={pot} /></View></View>;
}

/** Coins and streak shown when a Ludo game ends. */
export function ludoResultCard(ctx: AppCtx) {
  const { game, user } = ctx;
  if (game?.status === 'cancelled') return <View style={[s.card, { marginBottom: 0, borderWidth: 1, borderColor: c.line }]}><Text style={s.small}>Host ne game cancel kar diya.{game.stake ? ' Sabke coins wapas wallet me aa gaye.' : ''}</Text></View>;
  if (!game || game.status !== 'finished' || !game.result) return null;
  const won = game.winnerId === user?.id; const r = game.result;
  if (!won && !game.stake) return null;
  const amount = won ? (r.prize || 0) + (r.bonus || 0) : game.stake;
  return <View style={[s.card, s.row, { gap: 14, marginBottom: 0, borderWidth: 1, borderColor: won ? '#F1D48A' : c.line }]}>
    <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: won ? '#FCEFC7' : '#F1EFF5', alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={won ? 'trophy-variant' : 'dice-multiple-outline'} size={26} color={won ? '#B7791F' : c.muted} /></View>
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={{ fontSize: 22, fontWeight: '800', color: won ? '#1F7A45' : c.red, fontVariant: ['tabular-nums'] }}>{amount ? `${won ? '+' : '−'}${amount} coins` : 'Jeet gaye'}</Text>
      <Text style={s.small}>{won ? (r.bonus ? `Inme ${r.bonus} streak bonus ke hain. ${r.streak} jeet lagatar.` : r.streak > 0 ? `${r.streak} jeet lagatar` : 'Computer ke saath wali jeet streak me nahi judti.') : 'Is baar nahi hua. Streak dobara shuru hogi.'}</Text>
    </View>
  </View>;
}

/** Leave (lobby, fee refunded) or quit (running game, counts as a loss). */
export function ludoLeaveButton(ctx: AppCtx) {
  const { act, api, busy, game, setGame, user, navigate, ludoQuitAsk, setLudoQuitAsk } = ctx;
  if (!game || !game.playerIds?.includes(user?.id) || (game.out || []).includes(user?.id)) return null;
  if (game.status === 'waiting') return <TableButton quiet title={game.hostId === user?.id ? (game.stake ? 'Game cancel karo (coins wapas)' : 'Game cancel karo') : game.stake ? 'Game chhodo (coins wapas)' : 'Game chhodo'} disabled={busy} onPress={() => act(async () => { await api(`/games/${game.id}/ludo-leave`, 'POST', {}); setGame(null); navigate('games'); })} />;
  if (game.status !== 'playing') return null;
  if (!ludoQuitAsk) return <Pressable disabled={busy} onPress={() => setLudoQuitAsk(true)}><Text style={[s.small, { textAlign: 'center', color: c.red, fontWeight: '800', paddingVertical: 8 }]}>Game chhodo</Text></Pressable>;
  return <View style={[s.card, { gap: 10 }]}><Text style={s.cardTitle}>Pakka chhodna hai?</Text><Text style={s.small}>Beech me chhodne par haar maani jayegi{game.stake ? ` aur ${game.stake} coins wapas nahi milenge` : ''}.</Text><View style={[s.row, { gap: 10 }]}><View style={{ flex: 1 }}><TableButton quiet title="Khelte raho" onPress={() => setLudoQuitAsk(false)} /></View><View style={{ flex: 1 }}><TableButton title="Haan, chhodo" disabled={busy} onPress={() => act(async () => { setLudoQuitAsk(false); setGame(await api(`/games/${game.id}/ludo-quit`, 'POST', {})); })} /></View></View></View>;
}
