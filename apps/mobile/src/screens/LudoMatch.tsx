// Ludo quick match: pick an entry fee and get seated with new people, with a countdown while it searches.
// Free games fill empty seats with computer players when the countdown ends; coin games wait for real players.
// Also the popup shown when a Ludo game ends. Original Party App design.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Dice, LUDO } from '../games/Ludo';
import { Coin, Photo } from '../components/ui';
import { c } from '../theme';
import { Item } from '../types';
import { firstName } from '../utils';
import type { AppCtx } from '../state/context';
import { TableButton } from './LudoCoinPages';
import { enterLudoTable } from './LudoInvite';

const SEAT = [LUDO.red, LUDO.green, LUDO.yellow, LUDO.blue];
const native = Platform.OS !== 'web';

/** Empty seat that pulses while the search runs. */
function SearchingSeat({ color, delay }: { color: string; delay: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { const loop = Animated.loop(Animated.sequence([Animated.delay(delay), Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: native }), Animated.timing(v, { toValue: 0, duration: 700, easing: Easing.in(Easing.quad), useNativeDriver: native })])); loop.start(); return () => loop.stop(); }, []);
  return <Animated.View style={[st.slot, { borderColor: color, borderStyle: 'dashed', opacity: v.interpolate({ inputRange: [0, 1], outputRange: [.45, 1] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [.92, 1.06] }) }] }]}>
    <Ionicons name="help" size={26} color="#FFFFFFAA" />
  </Animated.View>;
}

function LudoMatchPage({ ctx }: { ctx: AppCtx }) {
  const { act, api, busy, ludoMe, ludoStake, setLudoStake, user } = ctx;
  const [m, setM] = useState<Item>({ status: 'idle' }); const [now, setNow] = useState(Date.now());
  const latest = useRef(m); latest.current = m; const entering = useRef(false);
  const stakes: number[] = ludoMe?.stakes || [0, 50, 100, 500, 1000];
  const coins = ludoMe?.coins ?? user?.coins ?? 0;
  const searching = m.status === 'searching';
  // While searching, check in every second: it keeps our place in the queue and picks up the match.
  useEffect(() => { if (!searching) return; const t = setInterval(() => { setNow(Date.now()); api('/ludo/match').then(setM).catch(() => {}); }, 1000); return () => clearInterval(t); }, [searching]);
  useEffect(() => { if (m.status !== 'matched' || entering.current) return; entering.current = true; act(async () => { await enterLudoTable(ctx, await api(`/games/${m.gameId}/ludo`)); }); }, [m.status, m.gameId]);
  // Leaving the page stops the search.
  useEffect(() => () => { if (latest.current.status === 'searching') api('/ludo/match/cancel', 'POST', {}).catch(() => {}); }, []);
  const find = (stake: number) => act(async () => { entering.current = false; setLudoStake(stake); setM(await api('/ludo/match', 'POST', { stake })); setNow(Date.now()); });
  const cancel = () => act(async () => { setM(await api('/ludo/match/cancel', 'POST', {})); });

  if (searching || m.status === 'matched') {
    const others: Item[] = m.others || [];
    const secs = Math.max(0, Math.ceil((Date.parse(m.startsBy || '') - now) / 1000)) || 0;
    const free = !m.stake;
    return <View style={{ gap: 16 }}>
      <LinearGradient colors={['#2B1A5C', '#1A1038']} style={st.stage}>
        <Text style={st.kicker}>QUICK MATCH</Text>
        <Text style={st.title}>{m.status === 'matched' ? 'Players found!' : 'Finding players…'}</Text>
        <View style={st.slots}>
          <View style={[st.slot, { borderColor: SEAT[0] }]}><Photo uri={user?.photo} name={user?.name} size={58} /></View>
          {[1, 2, 3].map(i => { const p = others[i - 1]; return p ? <View key={p.id} style={[st.slot, { borderColor: SEAT[i] }]}><Photo uri={p.photo} name={p.name} size={58} /></View> : <SearchingSeat key={i} color={SEAT[i]} delay={i * 180} />; })}
        </View>
        <View style={st.names}>{[user, ...others].slice(0, 4).map((p, i) => <Text key={p?.id || i} style={st.nameText} numberOfLines={1}>{i === 0 ? 'You' : firstName(p?.name || '')}</Text>)}</View>
        <View style={st.timer}><MaterialCommunityIcons name="timer-sand" size={18} color="#FFD166" /><Text style={st.timerText}>{m.status === 'matched' ? 'Opening the table…' : secs > 0 ? `Starts in ${secs}s` : free ? 'Starting…' : 'Still looking for players'}</Text></View>
        <View style={st.feeRow}><Text style={st.feeLabel}>Entry</Text>{free ? <Text style={st.feeFree}>Free</Text> : <Coin n={m.stake} dark />}</View>
      </LinearGradient>
      <Text style={st.note}>{free ? 'If nobody else joins before the countdown ends, computer players take the empty seats.' : 'Coin games only start with real players, so this can take a little longer. The entry fee is taken when the game starts.'}</Text>
      {searching && <TableButton quiet title="Cancel search" disabled={busy} onPress={cancel} />}
    </View>;
  }

  const noMatch = m.status === 'no-match';
  return <View style={{ gap: 16 }}>
    <LinearGradient colors={['#145A4A', '#0E2E36']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.hero}>
      <View style={{ flex: 1, gap: 6 }}><Text style={st.heroKicker}>QUICK MATCH</Text><Text style={st.heroTitle}>Play Ludo with new people</Text><Text style={st.heroSub}>Pick an entry fee. Everyone who picks the same fee is seated at one table, up to 4 players.</Text></View>
      <View style={{ transform: [{ rotate: '8deg' }] }}><Dice value={5} size={58} /></View>
    </LinearGradient>
    {noMatch && <View style={st.banner}><Ionicons name="information-circle" size={20} color="#9A5B00" /><Text style={st.bannerText}>{m.reason === 'coins' ? 'You don’t have enough coins for that entry fee any more.' : `Nobody else is looking for a ${m.stake}-coin game right now. No coins were taken.`}</Text></View>}
    <Text style={st.section}>Entry fee</Text>
    <View style={st.stakes}>{stakes.map(n => { const short = coins < n; const on = ludoStake === n;
      return <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: on, disabled: short }} disabled={short} onPress={() => setLudoStake(n)} style={[st.stake, on && st.stakeOn, short && { opacity: .4 }]}>
        {n ? <Coin n={n} dark={on} /> : <Text style={[st.stakeText, on && { color: 'white' }]}>Free</Text>}
      </Pressable>; })}</View>
    <View style={st.walletRow}><Text style={st.small}>Your coins</Text><Coin n={coins} /></View>
    <TableButton title={noMatch && m.stake === ludoStake ? 'Keep searching' : 'Find players'} disabled={busy || coins < ludoStake} onPress={() => find(ludoStake)} />
    {noMatch && m.stake > 0 && <TableButton quiet title="Play free with computer players" disabled={busy} onPress={() => find(0)} />}
  </View>;
}

export function renderLudoMatch(ctx: AppCtx) {
  if (ctx.page !== 'ludo-match') return null;
  return <LudoMatchPage ctx={ctx} />;
}

/** Ends shown once per app session, so the popup doesn't come back after it is closed. */
const shownEnds = new Set<string>();

/** Popup when a Ludo game you played in ends: the result, then play again, find a new match, or stay. */
export function LudoEndPopup({ ctx }: { ctx: AppCtx }) {
  const { act, api, game, navigate, room, setGame, setLudoStake, user } = ctx;
  const [, setTick] = useState(0);
  const show = !!game && game.type === 'ludo' && game.status === 'finished' && !game.cancelled && (game.playerIds || []).includes(user?.id) && !shownEnds.has(game.id);
  if (!game || !show) return null;
  const close = () => { shownEnds.add(game.id); setTick(x => x + 1); };
  const won = game.winnerId === user?.id; const r: Item = game.result || {};
  const winner = (game.players || []).find((p: Item) => p.id === game.winnerId);
  const amount = won ? (r.prize || 0) + (r.bonus || 0) : game.stake || 0;
  const newTable = room?.id === game.roomId && room?.ludo && room.ludo.id !== game.id;
  const playAgain = () => act(async () => { close(); setGame(await api('/games/ludo', 'POST', { roomId: game.roomId, stake: game.stake || 0 })); });
  const quick = () => { close(); setLudoStake(game.stake || 0); navigate('ludo-match'); };
  return <Modal transparent animationType="fade" visible onRequestClose={close}>
    <View style={st.scrim}><View style={st.dialog}>
      <View style={[st.badge, { backgroundColor: won ? '#FCEFC7' : '#F1EFF5' }]}><MaterialCommunityIcons name={won ? 'trophy-variant' : 'flag-checkered'} size={34} color={won ? '#B7791F' : c.muted} /></View>
      <Text style={st.dialogTitle}>{won ? 'You won!' : `${winner ? (winner.bot ? winner.name : firstName(winner.name)) : 'Someone'} won`}</Text>
      {amount > 0 && <Text style={[st.amount, { color: won ? '#1F7A45' : c.red }]}>{won ? '+' : '−'}{amount} coins</Text>}
      <Text style={st.dialogText}>{won ? (r.bonus ? `Includes a ${r.bonus}-coin streak bonus. ${r.streak} wins in a row.` : r.streak > 0 ? `${r.streak} ${r.streak === 1 ? 'win' : 'wins'} in a row.` : 'Nice game!') : 'Good game. Try again?'}</Text>
      <View style={{ gap: 8, alignSelf: 'stretch' }}>
        <TableButton title={newTable ? 'Join the new table' : game.stake ? `Play again for ${game.stake} coins` : 'Play again'} onPress={playAgain} />
        <TableButton quiet title="Find a new match" onPress={quick} />
        <Pressable accessibilityRole="button" onPress={close} style={{ paddingVertical: 8 }}><Text style={st.closeText}>Close</Text></Pressable>
      </View>
    </View></View>
  </Modal>;
}

const st = StyleSheet.create({
  stage: { borderRadius: 24, padding: 20, gap: 14, alignItems: 'center' },
  kicker: { color: '#C9BFE6', fontSize: 11, fontWeight: '900', letterSpacing: 1.5 },
  title: { color: 'white', fontSize: 24, fontWeight: '900' },
  slots: { flexDirection: 'row', gap: 10, marginTop: 4 },
  slot: { width: 68, height: 68, borderRadius: 34, borderWidth: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF10' },
  names: { flexDirection: 'row', gap: 10 },
  nameText: { width: 68, textAlign: 'center', color: '#E7E0FA', fontSize: 12.5, fontWeight: '700' },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFFFFF14', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99 },
  timerText: { color: 'white', fontWeight: '800', fontSize: 15, fontVariant: ['tabular-nums'] },
  feeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  feeLabel: { color: '#C9BFE6', fontSize: 13 },
  feeFree: { color: '#BFF5DD', fontWeight: '800' },
  note: { color: c.faint, fontSize: 13.5, lineHeight: 19, textAlign: 'center' },
  hero: { borderRadius: 24, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroKicker: { color: '#8FE3C2', fontSize: 11, fontWeight: '900', letterSpacing: 1.5 },
  heroTitle: { color: 'white', fontSize: 22, fontWeight: '900' },
  heroSub: { color: '#D7F3EA', fontSize: 13, lineHeight: 18 },
  banner: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#FFF4D6', borderRadius: 14, padding: 12 },
  bannerText: { flex: 1, color: '#7A4A00', fontSize: 13.5, lineHeight: 19 },
  section: { fontSize: 16, fontWeight: '900', color: c.ink },
  stakes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stake: { minWidth: 76, alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1.5, borderColor: c.line, backgroundColor: 'white' },
  stakeOn: { backgroundColor: '#145A4A', borderColor: '#145A4A' },
  stakeText: { fontWeight: '800', color: c.ink },
  walletRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  small: { color: c.faint, fontSize: 13 },
  scrim: { flex: 1, backgroundColor: 'rgba(20,12,40,.6)', justifyContent: 'center', padding: 26 },
  dialog: { backgroundColor: 'white', borderRadius: 22, padding: 22, gap: 10, alignItems: 'center', maxWidth: 420, width: '100%', alignSelf: 'center' },
  badge: { width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center' },
  dialogTitle: { fontSize: 22, fontWeight: '900', color: c.ink },
  amount: { fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] },
  dialogText: { color: c.faint, fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 4 },
  closeText: { textAlign: 'center', color: c.muted, fontWeight: '800' },
});
