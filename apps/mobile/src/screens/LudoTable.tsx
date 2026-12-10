// The Ludo table: lobby (seats) and the running game, with each player's photo at their corner of the board,
// player mics, an audience of watchers, a table chat everyone can use, and gifts to the players.
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Dice, LUDO, LudoBoard, Pawn, TABLE } from '../games/Ludo';
import { Item } from '../types';
import { GiftArt, GiftBurst, Photo } from '../components/ui';
import { s } from '../styles';
import { c } from '../theme';
import { firstName } from '../utils';
import type { AppCtx } from '../state/context';
import { connectAudio } from '../../audio';
import GiftDrawer from '../../GiftDrawer';
import { TableButton, gameAct, ludoLeaveButton, ludoPotStrip, ludoResultCard } from './LudoCoinPages';

const SEAT_COLORS = ['red', 'green', 'yellow', 'blue'];
const native = Platform.OS !== 'web';

function HomeDots({ n, color }: { n: number; color: string }) {
  return <View style={{ flexDirection: 'row', gap: 3 }}>{[0, 1, 2, 3].map(i => <View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: i < n ? LUDO[color] : 'transparent', borderWidth: 1.2, borderColor: LUDO[color] }} />)}</View>;
}

/** Tells the table that this person is sitting in the audience while the page is open. Players are ignored by the API. */
function LudoPresence({ api, gameId }: { api: AppCtx['api']; gameId: string }) {
  useEffect(() => { api(`/games/${gameId}/ludo-watch`, 'POST', {}).catch(() => {}); return () => { api(`/games/${gameId}/ludo-unwatch`, 'POST', {}).catch(() => {}); }; }, [gameId]);
  return null;
}

/** Coloured ring around a player's photo. It pulses while it is that player's turn. */
function TurnRing({ color, active, size, children }: { color: string; active: boolean; size: number; children: React.ReactNode }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (!active) { pulse.setValue(0); return; } const loop = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 1, duration: 650, easing: Easing.out(Easing.quad), useNativeDriver: native }), Animated.timing(pulse, { toValue: 0, duration: 650, easing: Easing.in(Easing.quad), useNativeDriver: native })])); loop.start(); return () => loop.stop(); }, [active]);
  const ring = size + 10;
  return <View style={{ width: ring, height: ring, alignItems: 'center', justifyContent: 'center' }}>
    {active && <Animated.View pointerEvents="none" style={{ position: 'absolute', width: ring + 8, height: ring + 8, borderRadius: ring, borderWidth: 3, borderColor: color, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [.85, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [.92, 1.18] }) }] }} />}
    <View style={{ width: ring, height: ring, borderRadius: ring / 2, borderWidth: 3.5, borderColor: color, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center' }}>{children}</View>
  </View>;
}

/** A player's own mic on the table: connects voice with a fresh token (players may talk) and tells the table. */
function toggleLudoMic(ctx: AppCtx) {
  const { api, audioRef, game, setAudioConnected, setGame, setMicOn, user } = ctx;
  gameAct(ctx, async () => {
    const on = !game?.mics?.[user!.id];
    if (on) {
      const cred = await api(`/rooms/${game!.roomId}/rtc-token`, 'POST', {});
      const old = audioRef.current; audioRef.current = null; if (old) await old.disconnect().catch(() => {});
      let conn: any = null;
      conn = await connectAudio(cred.url, cred.token, () => { if (audioRef.current === conn) { audioRef.current = null; setAudioConnected(false); setMicOn(false); } });
      audioRef.current = conn; setAudioConnected(true);
      await conn.setMicrophone(true); setMicOn(true);
    } else { await audioRef.current?.setMicrophone(false).catch(() => {}); setMicOn(false); }
    setGame(await api(`/games/${game!.id}/ludo-mic`, 'POST', { on }));
  });
}

const openLudoGift = (ctx: AppCtx, id?: string) => {
  const humans = (ctx.game?.players || []).filter((p: Item) => !p.bot && p.id !== ctx.user?.id && !(ctx.game?.forfeited || []).includes(p.id));
  if (!humans.length) { ctx.setNotice('There is no one at the table to send a gift to yet.'); return; }
  ctx.setRecipient(id && humans.some((p: Item) => p.id === id) ? id : humans[0].id); ctx.setSheet('gift');
};

/** Voice controls and the audience count, above the board. */
function tableBar(ctx: AppCtx, isPlayer: boolean) {
  const { audioConnected, game, joinAudio, room, user } = ctx;
  const watchers: Item[] = game?.watchers || [];
  const myMic = !!game?.mics?.[user?.id];
  return <View style={st.topBar}>
    <View style={{ flex: 1, gap: 1 }}>
      <Text style={st.roomName} numberOfLines={1}>{room?.title || 'Ludo table'}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Ionicons name="eye-outline" size={14} color={c.muted} /><Text style={st.small}>{watchers.length} watching</Text></View>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={audioConnected ? 'Stop listening to voice' : 'Listen to voice'} onPress={joinAudio} style={[st.roundBtn, audioConnected && { backgroundColor: TABLE.felt, borderColor: TABLE.felt }]}>
      <MaterialCommunityIcons name={audioConnected ? 'headphones' : 'headphones-off'} size={20} color={audioConnected ? 'white' : TABLE.ink} />
    </Pressable>
    {isPlayer && <Pressable accessibilityRole="button" accessibilityLabel={myMic ? 'Turn your mic off' : 'Turn your mic on'} onPress={() => toggleLudoMic(ctx)} style={[st.roundBtn, myMic && { backgroundColor: '#1F8A4D', borderColor: '#1F8A4D' }]}>
      <MaterialCommunityIcons name={myMic ? 'microphone' : 'microphone-off'} size={20} color={myMic ? 'white' : TABLE.ink} />
    </Pressable>}
  </View>;
}

/** People sitting in the audience. */
function audienceRow(ctx: AppCtx) {
  const { game, user } = ctx;
  const watchers: Item[] = game?.watchers || [];
  const meWatching = watchers.some(w => w.id === user?.id);
  return <View style={st.audience}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={st.sectionTitle}>Audience</Text>
      {meWatching && <Text style={st.small}>You are watching</Text>}
    </View>
    {watchers.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{watchers.slice(0, 11).map(w => <View key={w.id} style={{ alignItems: 'center', width: 48, gap: 3 }}><Photo uri={w.photo} name={w.name} size={38} /><Text style={st.tiny} numberOfLines={1}>{w.id === user?.id ? 'You' : firstName(w.name)}</Text></View>)}{watchers.length > 11 && <View style={st.more}><Text style={st.moreText}>+{watchers.length - 11}</Text></View>}</View>
      : <Text style={st.small}>No one is watching yet. Anyone in the room can sit here and watch.</Text>}
  </View>;
}

/** Table chat: players and watchers talk here. It is the room chat, so the room sees it too. */
function tableChat(ctx: AppCtx) {
  const { game, messages, sendMessage, setText, text, user, who } = ctx;
  const lines = (messages || []).filter((m: Item) => m.roomId === game?.roomId && !!m.text && m.kind !== 'ludo-open').slice(-8);
  return <View style={st.chat}>
    <Text style={st.sectionTitle}>Table chat</Text>
    {lines.length ? lines.map((m: Item) => { const a = m.system ? null : m.fromId === user?.id ? user : (m.author || who(m.fromId)); const playing = (game?.playerIds || []).includes(m.fromId); const col = playing ? LUDO[game?.colors?.[m.fromId]] : undefined;
      return m.system ? <Text key={m.id} style={[st.small, { textAlign: 'center', paddingVertical: 2 }]}>{m.text}</Text>
        : <View key={m.id} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}><Photo uri={a?.photo} name={a?.name} size={26} /><Text style={st.chatText}><Text style={{ fontWeight: '800', color: col || TABLE.ink }}>{m.fromId === user?.id ? 'You' : firstName(a?.name || 'Player')}{playing ? '' : ' · watching'}  </Text>{m.text}</Text></View>; })
      : <Text style={st.small}>Say hi to the table. Players and watchers can all chat here.</Text>}
    <View style={st.chatRow}>
      <Pressable accessibilityRole="button" accessibilityLabel="Send a gift to a player" onPress={() => openLudoGift(ctx)} style={st.giftBtn}><MaterialCommunityIcons name="gift" size={20} color="white" /></Pressable>
      <TextInput value={text} onChangeText={setText} placeholder="Message the table" placeholderTextColor={c.faint} style={st.input} returnKeyType="send" onSubmitEditing={sendMessage} maxLength={300} />
      <Pressable accessibilityRole="button" accessibilityLabel="Send message" onPress={sendMessage} disabled={!text.trim()} style={[st.sendBtn, !text.trim() && { opacity: .45 }]}><Ionicons name="send" size={17} color="white" /></Pressable>
    </View>
  </View>;
}

export function renderLudoGame(ctx: AppCtx) {
  const { api, game, page, setGame, user, width } = ctx; const busy = false;
  if (!(page === 'game' && game && game.type === 'ludo')) return null;
  const players: Item[] = game.players || [];
  const isHost = game.hostId === user?.id;
  const inGame = game.playerIds?.includes(user?.id);
  const isPlayer = inGame && !(game.forfeited || []).includes(user?.id) && game.status !== 'finished';
  const myTurn = game.status === 'playing' && game.turn === user?.id;
  const canRoll = myTurn && game.phase === 'roll';
  const turnP = players.find(p => p.id === game.turn);
  const winner = players.find(p => p.id === game.winnerId);
  const ludoAct = (path: string, body: Item = {}) => gameAct(ctx, async () => { setGame(await api(`/games/${game.id}/${path}`, 'POST', body)); });
  const boardSize = Math.min(width, 520) - 28;
  const nameOf = (p: Item) => (p.id === user?.id ? 'You' : p.bot ? p.name : firstName(p.name));
  const presence = <LudoPresence key={game.id} api={api} gameId={game.id} />;

  if (game.status === 'waiting') {
    const seat = (i: number) => { const p = players[i]; const col = SEAT_COLORS[i];
      return <View key={i} style={[st.seat, { backgroundColor: p ? LUDO[col] : 'rgba(255,255,255,.08)' }]}>
        {p ? <><Photo uri={p.photo} name={p.name} size={46} /><Text style={st.seatName} numberOfLines={1}>{nameOf(p)}</Text><Text style={st.seatRole}>{p.bot ? 'Computer' : p.id === game.hostId ? 'Host' : 'Ready'}</Text></>
          : <><View style={st.emptySeat}><Ionicons name="add" size={22} color="rgba(255,255,255,.55)" /></View><Text style={[st.seatRole, { marginTop: 6 }]}>Open seat</Text></>}
      </View>; };
    return <View style={{ gap: 14 }}>
      {presence}
      {tableBar(ctx, !!isPlayer)}
      <View style={st.table}>
        <View style={st.tableHead}><Text style={st.tableTitle}>Ludo table</Text><Text style={st.tableCount}>{players.length} / 4</Text></View>
        <View style={st.seatGrid}>{[0, 1, 2, 3].map(seat)}</View>
        <Text style={st.rules}>Roll a 6 to bring a token out. First to get all four tokens home wins.</Text>
      </View>
      {ludoPotStrip(game)}
      {!inGame && players.length < 4 && <TableButton title={game.stake ? `Take a seat for ${game.stake} coins` : 'Take a seat'} disabled={busy} onPress={() => ludoAct('ludo-join')} />}
      {isHost && players.length < 4 && !game.stake && <TableButton title="Add a computer player" quiet disabled={busy} onPress={() => ludoAct('ludo-bot')} />}
      {isHost ? <TableButton title={players.length >= 2 ? 'Start game' : 'Waiting for at least 2 players'} disabled={busy || players.length < 2} onPress={() => ludoAct('ludo-start')} /> : <Text style={st.note}>The host starts the game. Anyone in the room can take an open seat or sit in the audience.</Text>}
      {ludoLeaveButton(ctx)}
      {audienceRow(ctx)}
      {tableChat(ctx)}
    </View>;
  }

  const status = game.cancelled ? 'Table closed'
    : game.status === 'finished' ? (game.winnerId === user?.id ? 'You won' : winner ? `${nameOf(winner)} won` : 'Game over')
    : myTurn ? (game.phase === 'roll' ? 'Your turn' : 'Pick a token') : `${turnP ? nameOf(turnP) : 'Player'}'s turn`;
  const hint = game.status !== 'playing' ? game.log?.[0] : canRoll ? 'Tap the dice to roll' : myTurn ? `You rolled ${game.dice}. Tap a raised token to move it.` : game.log?.[0];
  const byColor: Record<string, Item | undefined> = {}; for (const p of players) { const col = game.colors?.[p.id]; if (col) byColor[col] = p; }

  // A player's corner: photo in their colour ring (pulsing on their turn), mic and gift badges, name, tokens home, and the dice on their turn.
  const corner = (col: string, side: 'left' | 'right') => {
    const p = byColor[col];
    if (!p) return <View style={{ flex: 1 }} />;
    const on = game.turn === p.id && game.status === 'playing'; const out = (game.forfeited || []).includes(p.id);
    const home = (game.tokens?.[p.id] || []).filter((x: number) => x === 56).length;
    const me = p.id === user?.id; const mic = !!game.mics?.[p.id]; const giftable = !p.bot && !me && !out;
    const photo = <Pressable accessibilityRole="button" accessibilityLabel={giftable ? `Send a gift to ${nameOf(p)}` : nameOf(p)} disabled={!giftable && !(me && isPlayer)} onPress={() => (giftable ? openLudoGift(ctx, p.id) : toggleLudoMic(ctx))}>
      <TurnRing color={on ? 'white' : LUDO[col]} active={on} size={40}>{p.bot ? <View style={[st.bot, { backgroundColor: LUDO[col] }]}><MaterialCommunityIcons name="robot-happy-outline" size={24} color="white" /></View> : <Photo uri={p.photo} name={p.name} size={44} />}</TurnRing>
      {!p.bot && <View style={[st.badge, { right: -2, bottom: -2, backgroundColor: mic ? '#1F8A4D' : '#8D8796' }]}><MaterialCommunityIcons name={mic ? 'microphone' : 'microphone-off'} size={12} color="white" /></View>}
      {giftable && <View style={[st.badge, { right: -2, top: -2, backgroundColor: '#E0306A' }]}><MaterialCommunityIcons name="gift" size={12} color="white" /></View>}
    </Pressable>;
    // Same card as the PDF screen (white card, colour edge, filled with the player's colour on their turn), placed at the player's corner.
    const info = <View style={{ flexShrink: 1, gap: 4, alignItems: side === 'left' ? 'flex-start' : 'flex-end' }}>
      <Text style={[st.playerName, on && { color: 'white' }, out && { color: c.faint }]} numberOfLines={1}>{nameOf(p)}</Text>
      {out ? <Text style={st.small}>Left the game</Text> : on ? <Text style={{ fontSize: 12.5, fontWeight: '800', color: 'rgba(255,255,255,.92)' }}>{me ? 'Your turn' : 'Their turn'}</Text> : <HomeDots n={home} color={col} />}
    </View>;
    const edge = side === 'left' ? { borderLeftWidth: 4, borderLeftColor: LUDO[col] } : { borderRightWidth: 4, borderRightColor: LUDO[col] };
    return <View style={[st.corner, edge, { flexDirection: side === 'left' ? 'row' : 'row-reverse', opacity: out ? .55 : 1 }, on && { backgroundColor: LUDO[col], borderColor: LUDO[col], ...Platform.select({ web: { boxShadow: `0 6px 16px ${LUDO[col]}55` } as any, default: { elevation: 4 } }) }]}>{photo}{info}</View>;
  };

  return <View style={{ gap: 12 }}>
    {presence}
    {tableBar(ctx, !!isPlayer)}
    {ludoPotStrip(game)}
    {ludoResultCard(ctx)}
    <View style={st.cornerRow}>{corner('red', 'left')}{corner('green', 'right')}</View>
    <LudoBoard g={game} me={user?.id} size={boardSize} onToken={i => ludoAct('ludo-move', { token: i })} />
    <View style={st.cornerRow}>{corner('blue', 'left')}{corner('yellow', 'right')}</View>
    <Pressable accessibilityRole="button" accessibilityLabel={canRoll ? 'Roll the dice' : 'Dice'} disabled={!canRoll} onPress={() => ludoAct('roll')} style={st.bar}>
      <View style={[st.tray, canRoll && { borderColor: '#FFD166' }]}><Dice value={game.dice} size={54} skin={game.skins?.[game.turn]?.dice} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{turnP && game.status === 'playing' ? <Pawn color={game.colors?.[turnP.id]} size={18} /> : <MaterialCommunityIcons name={game.winnerId === user?.id ? 'trophy' : 'flag-checkered'} size={18} color={TABLE.wood} />}<Text style={st.status}>{status}</Text></View>
        {!!hint && <Text style={st.hint} numberOfLines={2}>{hint}</Text>}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={ctx.soundOn ? 'Turn game sounds off' : 'Turn game sounds on'} onPress={ctx.toggleSound} hitSlop={10} style={{ alignSelf: 'flex-start', padding: 4 }}><MaterialCommunityIcons name={ctx.soundOn ? 'volume-high' : 'volume-off'} size={22} color={ctx.soundOn ? TABLE.ink : c.faint} /></Pressable>
    </Pressable>
    {game.log?.length > 1 && <View style={{ gap: 2, paddingHorizontal: 4 }}>{game.log.slice(1, 4).map((l: string, k: number) => <Text key={k} style={[st.hint, { opacity: 1 - k * .25 }]}>{l}</Text>)}</View>}
    {game.status === 'finished' && <TableButton title={game.stake ? `Play again for ${game.stake} coins` : 'Play again'} onPress={() => ctx.act(async () => { setGame(await api('/games/ludo', 'POST', { roomId: game.roomId, stake: game.stake || 0 })); })} />}
    {ludoLeaveButton(ctx)}
    {audienceRow(ctx)}
    {tableChat(ctx)}
  </View>;
}

/** Drawn above the page: the gift drawer for the players, and the gift banner and burst when someone sends one. */
export function renderLudoOverlay(ctx: AppCtx) {
  const { api, banner, bannerX, burst, game, insets, openWallet, page, recipient, refresh, setGiftEvent, setSheet, sheet, user } = ctx;
  if (!(page === 'game' && game?.type === 'ludo')) return null;
  const members = (game.players || []).filter((p: Item) => !p.bot && p.id !== user?.id && !(game.forfeited || []).includes(p.id));
  return <>
    {banner && <Animated.View pointerEvents="none" style={[s.giftBanner, { position: 'absolute', left: 0, right: 0, zIndex: 50, top: insets.top + 64, transform: [{ translateX: bannerX }] }]}><LinearGradient colors={['#FF2E74F0', '#8B3DFFF0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.giftBannerInner}><Photo uri={banner.from?.photo} name={banner.from?.name} size={36} /><View style={{ flex: 1 }}><Text style={s.gbName} numberOfLines={1}>{banner.from?.name}</Text><Text style={s.gbText} numberOfLines={1}>sent {banner.giftId ? banner.giftId[0].toUpperCase() + banner.giftId.slice(1) : 'a gift'} to {banner.to?.name}</Text></View><GiftArt id={banner.giftId} size={40} /><Text style={s.gbQty}>x{banner.qty}</Text></LinearGradient></Animated.View>}
    <GiftBurst burst={burst} />
    {sheet === 'gift' && members.length > 0 && <>
      <Pressable accessibilityLabel="Close gifts" style={s.scrim} onPress={() => setSheet('')} />
      <GiftDrawer api={api} user={user!} roomId={game.roomId} initialRecipient={recipient} members={members} bottom={insets.bottom} onClose={() => setSheet('')} onWallet={() => { setSheet(''); openWallet(); }} onSent={t => { setGiftEvent({ ...t, key: t.id + Date.now() }); refresh(); }} />
    </>}
  </>;
}

const st = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'white', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: c.line },
  roomName: { fontSize: 15.5, fontWeight: '800', color: TABLE.ink },
  roundBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center', backgroundColor: 'white' },
  table: { backgroundColor: TABLE.wood, borderRadius: 18, padding: 14, gap: 12, borderTopWidth: 2, borderTopColor: TABLE.woodLight },
  tableHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  tableTitle: { color: '#FFF6E6', fontSize: 22, fontWeight: '800', letterSpacing: -.3 },
  tableCount: { color: '#F0D9B8', fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  seatGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  seat: { width: '48.6%', flexGrow: 1, borderRadius: 12, paddingVertical: 14, alignItems: 'center', gap: 2 },
  emptySeat: { width: 46, height: 46, borderRadius: 23, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,.4)', alignItems: 'center', justifyContent: 'center' },
  seatName: { color: 'white', fontSize: 15.5, fontWeight: '800', marginTop: 6, maxWidth: '90%' },
  seatRole: { color: 'rgba(255,255,255,.78)', fontSize: 12.5, fontWeight: '600' },
  rules: { color: '#F0D9B8', fontSize: 13.5, lineHeight: 19 },
  note: { color: c.muted, fontSize: 14, textAlign: 'center' },
  cornerRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  corner: { flex: 1, alignItems: 'center', gap: 9, minHeight: 66, paddingVertical: 8, paddingHorizontal: 9, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: 'white' },
  bot: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'white' },
  playerName: { fontSize: 15, fontWeight: '800', color: TABLE.ink, maxWidth: 100 },
  turnTag: { color: 'white', fontSize: 11.5, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, overflow: 'hidden' },
  tray: { width: 76, height: 76, borderRadius: 14, backgroundColor: TABLE.felt, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: TABLE.feltDark },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: 'white', borderRadius: 14, padding: 10, borderWidth: 1, borderColor: c.line },
  status: { fontSize: 17, fontWeight: '800', color: TABLE.ink },
  hint: { fontSize: 13.5, color: c.muted, lineHeight: 19 },
  small: { fontSize: 12.5, color: c.muted },
  tiny: { fontSize: 11, color: c.muted, maxWidth: 48 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: TABLE.ink },
  audience: { backgroundColor: 'white', borderRadius: 14, padding: 12, gap: 10, borderWidth: 1, borderColor: c.line },
  more: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F1EFF5', alignItems: 'center', justifyContent: 'center' },
  moreText: { fontSize: 12, fontWeight: '800', color: c.muted },
  chat: { backgroundColor: 'white', borderRadius: 14, padding: 12, gap: 8, marginBottom: 60, borderWidth: 1, borderColor: c.line },
  chatText: { flex: 1, fontSize: 14, color: TABLE.ink, lineHeight: 19 },
  chatRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  input: { flex: 1, height: 42, borderRadius: 21, backgroundColor: '#F4F2F7', paddingHorizontal: 14, fontSize: 14.5, color: TABLE.ink },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: TABLE.felt, alignItems: 'center', justifyContent: 'center' },
  giftBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#E0306A', alignItems: 'center', justifyContent: 'center' },
});
