// Ludo with coins: pick an entry fee, see your streak, buy dice/token skins, and the coin parts of the Ludo game screen.
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { s } from '../styles';
import { c } from '../theme';
import { Item } from '../types';
import { Button, Coin } from '../components/ui';
import { Dice, LUDO } from '../games/Ludo';
import { tokenLook } from '../games/ludoSkins';
import type { AppCtx } from '../state/context';

/** Winner's share of a pot after the app's cut (same rule as the API). */
const prize = (pot: number, feePercent = 10) => pot - Math.floor((pot * feePercent) / 100);

/** Loads wallet, streak and skins, then opens the Ludo setup page. */
export const openLudoSetup = (ctx: AppCtx) => ctx.act(async () => { ctx.setLudoMe(await ctx.api('/ludo/me')); ctx.navigate('ludo-setup'); });
const openLudoShop = (ctx: AppCtx) => ctx.act(async () => { const data = await ctx.api('/ludo/me'); ctx.setLudoMe(data); ctx.navigate('ludo-props'); });

export function TokenPreview({ color = 'red', skin, size = 34 }: { color?: string; skin?: string; size?: number }) {
  const tl = tokenLook(skin);
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: LUDO[color], borderWidth: 3, borderColor: tl.ring, alignItems: 'center', justifyContent: 'center' }}>{tl.icon ? <MaterialCommunityIcons name={tl.icon} size={size * .55} color="#FFFFFFE6" /> : <View style={{ width: size * .32, height: size * .32, borderRadius: size, backgroundColor: '#FFFFFFB3' }} />}</View>;
}

function StreakRow({ stats }: { stats: Item }) {
  const cells: [string, string | number][] = [['Played', stats.played ?? 0], ['Wins', stats.wins ?? 0], ['Streak', stats.streak ?? 0], ['Best', stats.bestStreak ?? 0]];
  return <View style={[s.row, { justifyContent: 'space-around', marginTop: 10 }]}>{cells.map(([k, v]) => <View key={k} style={{ alignItems: 'center' }}><Text style={s.heroStat}>{v}</Text><Text style={s.heroSub}>{k}</Text></View>)}</View>;
}

export function renderLudoSetup(ctx: AppCtx) {
  const { act, api, busy, ludoMe, ludoStake, navigate, page, room, setGame, setLudoStake } = ctx;
  if (page !== 'ludo-setup') return null;
  const me = ludoMe || {}; const stats = me.stats || {}; const stakes: number[] = me.stakes || [0, 50, 100, 500, 1000];
  const coins = me.coins ?? 0; const short = ludoStake > coins; const streak = stats.streak || 0; const from = me.streakBonusFrom ?? 3;
  return <View style={s.form}>
    <LinearGradient colors={['#2B0A55', '#E5484D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
      <View style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.heroTitle}>Ludo</Text><View style={[s.row, { backgroundColor: '#FFFFFF26', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 }]}><MaterialCommunityIcons name="fire" size={18} color={c.gold} /><Text style={{ color: 'white', fontWeight: '900' }}>{streak} jeet lagatar</Text></View></View>
      <Text style={s.heroSub}>{streak >= from ? `Streak chalu hai! Har coin game jeet pe ${me.streakBonusPercent ?? 10}% entry ka bonus.` : `${from} game lagatar jeeto (doston ke saath), phir har coin jeet pe bonus milega.`}</Text>
      <StreakRow stats={stats} />
    </LinearGradient>
    <View style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.label}>Entry fee chuno</Text><Coin n={coins} /></View>
    <View style={[s.row, { flexWrap: 'wrap', gap: 10 }]}>{stakes.map(n => { const on = n === ludoStake; return <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={n ? `${n} coins entry` : 'Free game'} onPress={() => setLudoStake(n)} style={{ minWidth: 92, flexGrow: 1, paddingVertical: 12, borderRadius: 16, alignItems: 'center', gap: 4, backgroundColor: on ? '#FFF3D6' : 'white', borderWidth: 2, borderColor: on ? c.gold : c.line }}>{n ? <Coin n={n} size={17} /> : <Text style={[s.menuText, { fontSize: 17 }]}>Free</Text>}<Text style={s.tiny}>{n ? `Jeeto ${prize(n * 2, me.feePercent)}+` : 'Computer ke saath bhi'}</Text></Pressable>; })}</View>
    <View style={s.infoBox}><Text style={s.small}>{ludoStake ? `Har player ${ludoStake} coins dega. Jeetne wale ko poora pot milega, ${me.feePercent ?? 10}% app fee kat ke (2 players: ${prize(ludoStake * 2, me.feePercent)}, 4 players: ${prize(ludoStake * 4, me.feePercent)}). Game shuru hone se pehle nikle to coins wapas. Beech me chhoda to haar.` : 'Free game me coins nahi lagte. Computer player bhi add kar sakte ho.'}</Text></View>
    {short && <Text style={[s.small, { color: c.red }]}>Wallet me itne coins nahi hain.</Text>}
    <Button title={ludoStake ? `Game banao · ${ludoStake} coins` : 'Free game banao'} disabled={busy || !room || short} onPress={() => act(async () => { setGame(await api('/games/ludo', 'POST', { roomId: room?.id, stake: ludoStake })); navigate('game'); })} />
    <Pressable onPress={() => openLudoShop(ctx)} style={[s.card, s.row, { gap: 12 }]}><Dice value={5} size={44} skin={me.equipped?.dice} /><TokenPreview skin={me.equipped?.token} /><View style={{ flex: 1 }}><Text style={s.cardTitle}>Ludo shop</Text><Text style={s.small}>Naye dice aur goti skins</Text></View><MaterialCommunityIcons name="chevron-right" size={24} color={c.faint} /></Pressable>
  </View>;
}

export function renderLudoProps(ctx: AppCtx) {
  const { act, api, busy, ludoMe, page, refresh, setLudoMe } = ctx;
  if (page !== 'ludo-props') return null;
  const props: Item[] = ludoMe?.props || [];
  const tap = (p: Item) => act(async () => { const data = await api(`/ludo/props/${p.id}/${p.owned ? 'equip' : 'buy'}`, 'POST', {}); setLudoMe((prev: Item | null) => ({ ...(prev || {}), ...data })); if (!p.owned) await refresh(); });
  const section = (slot: string, title: string) => <><Text style={[s.sectionTitle, { marginTop: 8, marginBottom: 8 }]}>{title}</Text><View style={s.listCard}>{props.filter(p => p.slot === slot).map((p, k, all) => <View key={p.id} style={[s.msgRow, k === all.length - 1 && { borderBottomWidth: 0 }]}>
    {slot === 'dice' ? <Dice value={6} size={46} skin={p.id} /> : <View style={{ flexDirection: 'row' }}>{['red', 'blue'].map((col, i) => <View key={col} style={{ marginLeft: i ? -10 : 0 }}><TokenPreview color={col} skin={p.id} size={36} /></View>)}</View>}
    <View style={{ flex: 1, gap: 3 }}><Text style={s.menuText}>{p.name}</Text>{p.price ? <Coin n={p.price} size={13} /> : <Text style={s.tiny}>Free</Text>}</View>
    {p.equipped ? <View style={[s.row, { gap: 4 }]}><MaterialCommunityIcons name="check-circle" size={18} color={c.teal} /><Text style={[s.small, { color: c.teal, fontWeight: '800' }]}>In use</Text></View> : <Button small soft={p.owned} title={p.owned ? 'Use' : 'Buy'} disabled={busy || (!p.owned && (ludoMe?.coins ?? 0) < p.price)} onPress={() => tap(p)} />}
  </View>)}</View></>;
  return <><View style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.bodyMuted}>Apne Ludo ko alag look do. Sab players ko board pe dikhega.</Text></View><View style={[s.row, { justifyContent: 'flex-end' }]}><Coin n={ludoMe?.coins ?? 0} /></View>{section('dice', 'Dice')}{section('token', 'Goti')}</>;
}

/** Entry fee / pot strip on the Ludo lobby and board. Nothing for free games. */
export function ludoPotStrip(game: Item) {
  if (!game?.stake) return null;
  const pot = game.result?.pot ?? game.stake * (game.paid?.length || 0);
  return <View style={[s.row, { justifyContent: 'space-between', backgroundColor: '#FFF3D6', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 }]}><View style={[s.row, { gap: 6 }]}><Text style={s.label}>Entry</Text><Coin n={game.stake} /></View><View style={[s.row, { gap: 6 }]}><MaterialCommunityIcons name="treasure-chest" size={20} color="#B45309" /><Text style={s.label}>Pot</Text><Coin n={pot} /></View></View>;
}

/** Coins and streak shown when a Ludo game ends. */
export function ludoResultCard(ctx: AppCtx) {
  const { game, user } = ctx;
  if (game?.status === 'cancelled') return <View style={s.infoBox}><Text style={s.small}>Host ne game cancel kar diya.{game.stake ? ' Sabke coins wapas wallet me aa gaye.' : ''}</Text></View>;
  if (!game || game.status !== 'finished' || !game.result) return null;
  const won = game.winnerId === user?.id; const r = game.result;
  if (!won && !game.stake) return null;
  return <LinearGradient colors={won ? ['#FFC23C', '#FF7A1A'] : ['#3B1E7A', '#1D1238']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.hero, { alignItems: 'center' }]}>
    <MaterialCommunityIcons name={won ? 'trophy' : 'emoticon-sad-outline'} size={40} color="white" />
    <Text style={s.heroTitle}>{won ? (r.prize ? `+${r.prize + (r.bonus || 0)} coins` : 'Jeet gaye!') : `-${game.stake} coins`}</Text>
    {won && !!r.bonus && <Text style={s.heroSub}>Streak bonus +{r.bonus} ({r.streak} jeet lagatar)</Text>}
    {won && !r.bonus && r.streak > 0 && <Text style={s.heroSub}>{r.streak} jeet lagatar</Text>}
    {!won && <Text style={s.heroSub}>Agli baar! Streak reset ho gaya.</Text>}
  </LinearGradient>;
}

/** Leave (lobby, fee refunded) or quit (running game, counts as a loss). */
export function ludoLeaveButton(ctx: AppCtx) {
  const { act, api, busy, game, setGame, user, navigate, ludoQuitAsk, setLudoQuitAsk } = ctx;
  if (!game || !game.playerIds?.includes(user?.id) || (game.out || []).includes(user?.id)) return null;
  if (game.status === 'waiting') return <Button soft title={game.hostId === user?.id ? (game.stake ? 'Game cancel karo (coins wapas)' : 'Game cancel karo') : game.stake ? 'Game chhodo (coins wapas)' : 'Game chhodo'} disabled={busy} onPress={() => act(async () => { await api(`/games/${game.id}/ludo-leave`, 'POST', {}); setGame(null); navigate('games'); })} />;
  if (game.status !== 'playing') return null;
  if (!ludoQuitAsk) return <Pressable disabled={busy} onPress={() => setLudoQuitAsk(true)}><Text style={[s.small, { textAlign: 'center', color: c.red, fontWeight: '800', paddingVertical: 8 }]}>Game chhodo</Text></Pressable>;
  return <View style={[s.card, { gap: 10 }]}><Text style={s.cardTitle}>Pakka chhodna hai?</Text><Text style={s.small}>Beech me chhodne par haar maani jayegi{game.stake ? ` aur ${game.stake} coins wapas nahi milenge` : ''}.</Text><View style={[s.row, { gap: 10 }]}><View style={{ flex: 1 }}><Button soft title="Khelte raho" onPress={() => setLudoQuitAsk(false)} /></View><View style={{ flex: 1 }}><Button title="Haan, chhodo" disabled={busy} onPress={() => act(async () => { setLudoQuitAsk(false); setGame(await api(`/games/${game.id}/ludo-quit`, 'POST', {})); })} /></View></View></View>;
}
