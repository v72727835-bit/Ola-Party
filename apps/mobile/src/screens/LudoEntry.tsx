// Ludo entry points outside the game page: the home Game tab, Ludo table cards in the party list,
// the "Ludo table open" chat card, the in-room Ludo button with its first-visit tip, and the
// "leaving = defeat" confirm dialog. Original Party App design.
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Dice, LUDO } from '../games/Ludo';
import { Button, Photo } from '../components/ui';
import { c } from '../theme';
import { Item } from '../types';
import type { AppCtx } from '../state/context';

const SEAT_COLORS = [LUDO.red, LUDO.green, LUDO.yellow, LUDO.blue];
const FELT: [string, string] = ['#0F3D3E', '#14272F'];

/** Four Ludo seats: the player's photo in a seat-coloured ring, or an empty "+" seat. */
export function LudoSeats({ players = [], size = 34 }: { players?: Item[]; size?: number }) {
  return <View style={st.seats}>{[0, 1, 2, 3].map(i => { const p = players[i]; return <View key={i} style={[st.seat, { width: size + 6, height: size + 6, borderRadius: (size + 6) / 2, borderColor: p ? SEAT_COLORS[i] : '#FFFFFF40', borderStyle: p ? 'solid' : 'dashed' }]}>
    {p ? (p.bot ? <View style={[st.botFace, { width: size, height: size, borderRadius: size / 2, backgroundColor: SEAT_COLORS[i] + '33' }]}><MaterialCommunityIcons name="robot-happy-outline" size={size * .6} color="white" /></View> : <Photo uri={p.photo} name={p.name} size={size} />)
      : <Ionicons name="add" size={size * .5} color="#FFFFFF80" />}
  </View>; })}</View>;
}

const statusLabel = (ludo: Item) => ludo.status === 'playing' ? 'In game' : (ludo.players?.length || 0) >= 4 ? 'Table full' : 'Seats open';

/** Party list card for a room that has an open Ludo table. */
export function LudoTableCard({ r, onPress }: { r: Item; onPress: () => void }) {
  const ludo = r.ludo; const owner = (r.people || []).find((p: Item) => p.id === r.ownerId);
  const free = 4 - (ludo.players?.length || 0);
  return <Pressable accessibilityRole="button" accessibilityLabel={`Ludo table in ${r.title}`} onPress={onPress} style={({ pressed }) => [st.cardWrap, pressed && { opacity: .9 }]}>
    <LinearGradient colors={FELT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.card}>
      <View style={st.cardTop}>
        <View><Photo uri={r.cover || owner?.photo} name={r.title} size={52} radius={14} /><View style={st.diceBadge}><MaterialCommunityIcons name="dice-5" size={14} color="white" /></View></View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={st.cardTitle} numberOfLines={1}>{r.title}</Text>
          <View style={st.row}><View style={[st.tag, ludo.status === 'playing' && { backgroundColor: '#F2B70533' }]}><View style={[st.dot, { backgroundColor: ludo.status === 'playing' ? LUDO.yellow : '#3BE38B' }]} /><Text style={st.tagText}>{statusLabel(ludo)}</Text></View>{r.locked && <Ionicons name="lock-closed" size={13} color="#FFFFFF99" />}</View>
        </View>
        <View style={st.online}><Ionicons name="people" size={13} color="#BFF5DD" /><Text style={st.onlineText}>{r.members?.length || 0}</Text></View>
      </View>
      <View style={st.cardBottom}>
        <LudoSeats players={ludo.players} size={30} />
        <View style={st.cta}><Text style={st.ctaText}>{ludo.status === 'waiting' && free > 0 ? `Join · ${free} free` : 'Watch'}</Text></View>
      </View>
    </LinearGradient>
  </Pressable>;
}

/** Home > Game tab: Ludo first, then every open Ludo table. */
export function renderGameHome(ctx: AppCtx) {
  const { busy, filteredRooms, openLudo, quickLudo, setTab, loading } = ctx;
  const tables = filteredRooms.filter(r => r.ludo);
  const waiting = tables.filter(r => r.ludo.status === 'waiting').length;
  return <View style={{ gap: 14 }}>
    <Pressable accessibilityRole="button" accessibilityLabel="Play Ludo now" disabled={busy} onPress={quickLudo}>
      <LinearGradient colors={['#145A4A', '#0E2E36']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.hero}>
        <View style={st.heroStripe}>{SEAT_COLORS.map(col => <View key={col} style={[st.heroStripeBit, { backgroundColor: col }]} />)}</View>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={st.heroKicker}>PARTY GAMES</Text>
          <Text style={st.heroTitle}>Ludo</Text>
          <Text style={st.heroSub}>Make friends in a room and play Ludo together. 2 to 4 players, free or for coins.</Text>
          <View style={st.heroBtn}><Ionicons name="play" size={15} color="#0E2E36" /><Text style={st.heroBtnText}>{waiting ? 'Play now' : 'Open a table'}</Text></View>
        </View>
        <View style={{ transform: [{ rotate: '-10deg' }] }}><Dice value={6} size={74} /></View>
      </LinearGradient>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Quick match with new people" disabled={busy} onPress={() => ctx.act(async () => { ctx.setLudoMe(await ctx.api('/ludo/me')); ctx.navigate('ludo-match'); })} style={({ pressed }) => [st.quick, pressed && { opacity: .9 }]}>
      <View style={st.quickIcon}><MaterialCommunityIcons name="account-search" size={24} color="white" /></View>
      <View style={{ flex: 1, gap: 2 }}><Text style={st.quickTitle}>Quick match</Text><Text style={st.quickNote}>Get seated with new people. Free or for coins.</Text></View>
      <Ionicons name="chevron-forward" size={20} color={c.faint} />
    </Pressable>
    <View style={st.statRow}>
      <View style={st.stat}><Text style={st.statNum}>{tables.length}</Text><Text style={st.statLabel}>Ludo tables</Text></View>
      <View style={st.stat}><Text style={st.statNum}>{waiting}</Text><Text style={st.statLabel}>Seats open</Text></View>
      <View style={st.stat}><Text style={st.statNum}>{tables.reduce((n, r) => n + (r.members?.length || 0), 0)}</Text><Text style={st.statLabel}>Online</Text></View>
    </View>
    <Text style={st.section}>Open Ludo tables</Text>
    {tables.map(r => <LudoTableCard key={r.id} r={r} onPress={() => openLudo(r)} />)}
    {!tables.length && !loading && <View style={st.empty}><MaterialCommunityIcons name="dice-multiple-outline" size={34} color={c.faint} /><Text style={st.emptyTitle}>No Ludo tables open</Text><Text style={st.emptyNote}>Tap Ludo above to open a table. Everyone in the room will be invited.</Text></View>}
    <Pressable onPress={() => setTab('Party')} style={st.moreGames}><Ionicons name="game-controller-outline" size={20} color={c.brand} /><Text style={st.moreGamesText}>Play UNO, Connect Four and Tic-tac-toe from Games in any room</Text><Ionicons name="chevron-forward" size={18} color={c.faint} /></Pressable>
  </View>;
}

/** Chat card posted when someone opens a Ludo table in the room. */
export function LudoAnnouncement({ m, room, onJoin }: { m: Item; room: Item; onJoin: () => void }) {
  const live = room.ludo?.id === m.gameId;
  return <LinearGradient colors={['#145A4AEE', '#0E2E36EE']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.ann}>
    <Dice value={6} size={34} />
    <View style={{ flex: 1, gap: 2 }}><Text style={st.annTitle}>Ludo table open</Text><Text style={st.annText}>{m.text}</Text>{live && <LudoSeats players={room.ludo.players} size={20} />}</View>
    {live ? <Pressable accessibilityRole="button" accessibilityLabel="Join Ludo" onPress={onJoin} style={st.annBtn}><Text style={st.annBtnText}>{room.ludo.status === 'waiting' ? 'Join' : 'Watch'}</Text></Pressable> : <Text style={st.annDone}>Ended</Text>}
  </LinearGradient>;
}

/** Ludo button floating in the room, with the first-visit tip above it. */
export function renderRoomLudo(ctx: AppCtx) {
  const { room, openLudo, showLudoGuide, dismissLudoGuide, sheet } = ctx;
  if (!room || sheet) return null;
  const ludo = room.ludo;
  return <View pointerEvents="box-none" style={st.pillWrap}>
    {showLudoGuide && <View style={st.tip}><Text style={st.tipText}>Play Ludo with people in this room</Text><Pressable accessibilityLabel="Close tip" hitSlop={10} onPress={dismissLudoGuide}><Ionicons name="close" size={16} color="#0E2E36" /></Pressable><View style={st.tipArrow} /></View>}
    <Pressable accessibilityRole="button" accessibilityLabel={ludo ? 'Open Ludo table' : 'Start Ludo'} onPress={() => { dismissLudoGuide(); openLudo(room); }}>
      <LinearGradient colors={['#1FA35B', '#0F6E5C']} style={st.pill}><MaterialCommunityIcons name="dice-5" size={20} color="white" /><Text style={st.pillText}>{ludo ? `Ludo ${ludo.players?.length || 0}/4` : 'Ludo'}</Text></LinearGradient>
    </Pressable>
  </View>;
}

/** "Leaving = defeat" confirm, for leaving the room or the Ludo seat while a game is running. */
export function renderLudoConfirm(ctx: AppCtx) {
  const { ludoConfirm, setLudoConfirm, forceLeaveRoom, leaveLudoSeat, game } = ctx;
  const playing = ludoConfirm === 'room' || game?.status === 'playing';
  return <Modal transparent visible={!!ludoConfirm} animationType="fade" onRequestClose={() => setLudoConfirm('')}>
    <View style={st.scrim}><View style={st.dialog}>
      <MaterialCommunityIcons name="flag-variant-outline" size={34} color={LUDO.red} />
      <Text style={st.dialogTitle}>{playing ? 'Leave this game?' : 'Leave your seat?'}</Text>
      <Text style={st.dialogText}>{playing ? 'This Ludo game is still running. If you leave now it counts as a loss and the others keep playing.' : 'The game hasn’t started yet. Your seat opens up for someone else and any entry fee is returned.'}</Text>
      <Button title={ludoConfirm === 'room' ? 'Leave room and take the loss' : 'Leave seat'} onPress={ludoConfirm === 'room' ? forceLeaveRoom : leaveLudoSeat} />
      <Button soft title="Keep playing" onPress={() => setLudoConfirm('')} />
    </View></View>
  </Modal>;
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  seats: { flexDirection: 'row', gap: 6 },
  seat: { borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  botFace: { alignItems: 'center', justifyContent: 'center' },
  cardWrap: { borderRadius: 20, overflow: 'hidden', marginBottom: 12 },
  card: { padding: 14, gap: 12, borderRadius: 20 },
  cardTop: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  cardTitle: { color: 'white', fontSize: 16, fontWeight: '800' },
  diceBadge: { position: 'absolute', right: -5, bottom: -5, backgroundColor: LUDO.green, borderRadius: 10, padding: 2, borderWidth: 2, borderColor: '#0F3D3E' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#3BE38B26', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  tagText: { color: 'white', fontSize: 12, fontWeight: '700' },
  online: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFFFFF14', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 99, alignSelf: 'flex-start' },
  onlineText: { color: '#BFF5DD', fontWeight: '800', fontSize: 12 },
  cardBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cta: { backgroundColor: '#F2B705', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99 },
  ctaText: { color: '#0E2E36', fontWeight: '900', fontSize: 13 },
  hero: { borderRadius: 24, padding: 18, paddingTop: 22, flexDirection: 'row', alignItems: 'center', gap: 12, overflow: 'hidden' },
  heroStripe: { position: 'absolute', top: 0, left: 0, right: 0, height: 6, flexDirection: 'row' },
  heroStripeBit: { flex: 1 },
  heroKicker: { color: '#8FE3C2', fontSize: 11, fontWeight: '900', letterSpacing: 1.5 },
  heroTitle: { color: 'white', fontSize: 30, fontWeight: '900' },
  heroSub: { color: '#D7F3EA', fontSize: 13, lineHeight: 18 },
  heroBtn: { marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: '#F2B705', paddingHorizontal: 16, paddingVertical: 9, borderRadius: 99 },
  heroBtnText: { color: '#0E2E36', fontWeight: '900' },
  quick: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'white', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: c.line },
  quickIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#145A4A', alignItems: 'center', justifyContent: 'center' },
  quickTitle: { fontSize: 16, fontWeight: '900', color: c.ink },
  quickNote: { fontSize: 13, color: c.faint },
  statRow: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, backgroundColor: 'white', borderRadius: 16, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: c.line },
  statNum: { fontSize: 20, fontWeight: '900', color: c.ink },
  statLabel: { fontSize: 12, color: c.faint, fontWeight: '600' },
  section: { fontSize: 17, fontWeight: '900', color: c.ink, marginTop: 4 },
  empty: { alignItems: 'center', gap: 6, padding: 22, backgroundColor: 'white', borderRadius: 18, borderWidth: 1, borderColor: c.line },
  emptyTitle: { fontWeight: '800', color: c.ink, fontSize: 15 },
  emptyNote: { color: c.faint, textAlign: 'center', fontSize: 13 },
  moreGames: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'white', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: c.line },
  moreGamesText: { flex: 1, color: c.ink, fontWeight: '600', fontSize: 13 },
  ann: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: '#3BE38B55', maxWidth: '96%' },
  annTitle: { color: '#8FE3C2', fontWeight: '900', fontSize: 12, letterSpacing: .5 },
  annText: { color: 'white', fontSize: 13 },
  annBtn: { backgroundColor: '#F2B705', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99 },
  annBtnText: { color: '#0E2E36', fontWeight: '900' },
  annDone: { color: '#FFFFFF80', fontSize: 12, fontWeight: '700' },
  pillWrap: { position: 'absolute', right: 12, bottom: 92, alignItems: 'flex-end', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 99, borderWidth: 1.5, borderColor: '#FFFFFF55' },
  pillText: { color: 'white', fontWeight: '900' },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F2B705', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14, maxWidth: 230 },
  tipText: { color: '#0E2E36', fontWeight: '800', fontSize: 13, flexShrink: 1 },
  tipArrow: { position: 'absolute', bottom: -6, right: 26, width: 12, height: 12, backgroundColor: '#F2B705', transform: [{ rotate: '45deg' }] },
  scrim: { flex: 1, backgroundColor: '#0009', justifyContent: 'center', padding: 28 },
  dialog: { backgroundColor: 'white', borderRadius: 22, padding: 22, gap: 12, alignItems: 'stretch' },
  dialogTitle: { fontSize: 18, fontWeight: '900', color: c.ink },
  dialogText: { color: c.faint, fontSize: 14, lineHeight: 20 },
});
