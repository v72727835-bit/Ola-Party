// The Ludo table: lobby (seats around the board) and the running game.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Dice, LUDO, LUDO_SOFT, LudoBoard, Pawn, TABLE } from '../games/Ludo';
import { Item } from '../types';
import { Photo } from '../components/ui';
import { c } from '../theme';
import { firstName } from '../utils';
import type { AppCtx } from '../state/context';
import { TableButton, ludoLeaveButton, ludoPotStrip, ludoResultCard } from './LudoCoinPages';

const SEAT_COLORS = ['red', 'green', 'yellow', 'blue'];

function HomeDots({ n, color }: { n: number; color: string }) {
  return <View style={{ flexDirection: 'row', gap: 3 }}>{[0, 1, 2, 3].map(i => <View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: i < n ? LUDO[color] : 'transparent', borderWidth: 1.2, borderColor: LUDO[color] }} />)}</View>;
}

export function renderLudoGame(ctx: AppCtx) {
  const { act, api, busy, game, page, setGame, user, width } = ctx;
  if (!(page === 'game' && game && game.type === 'ludo')) return null;
  const players: Item[] = game.players || [];
  const isHost = game.hostId === user?.id;
  const inGame = game.playerIds?.includes(user?.id);
  const myTurn = game.status === 'playing' && game.turn === user?.id;
  const canRoll = myTurn && game.phase === 'roll';
  const turnP = players.find(p => p.id === game.turn);
  const winner = players.find(p => p.id === game.winnerId);
  const ludoAct = (path: string, body: Item = {}) => act(async () => { setGame(await api(`/games/${game.id}/${path}`, 'POST', body)); });
  const boardSize = Math.min(width, 520) - 28;
  const nameOf = (p: Item) => (p.id === user?.id ? 'Aap' : p.bot ? p.name : firstName(p.name));

  if (game.status === 'waiting') {
    const seat = (i: number) => { const p = players[i]; const col = SEAT_COLORS[i];
      return <View key={i} style={[st.seat, { backgroundColor: p ? LUDO[col] : 'rgba(255,255,255,.08)' }]}>
        {p ? <><Photo uri={p.photo} name={p.name} size={46} /><Text style={st.seatName} numberOfLines={1}>{nameOf(p)}</Text><Text style={st.seatRole}>{p.bot ? 'Computer' : p.id === game.hostId ? 'Host' : 'Ready'}</Text></>
          : <><View style={st.emptySeat}><Ionicons name="add" size={22} color="rgba(255,255,255,.55)" /></View><Text style={[st.seatRole, { marginTop: 6 }]}>Khali seat</Text></>}
      </View>; };
    return <View style={{ gap: 14 }}>
      <View style={st.table}>
        <View style={st.tableHead}><Text style={st.tableTitle}>Ludo table</Text><Text style={st.tableCount}>{players.length} / 4</Text></View>
        <View style={st.seatGrid}>{[0, 1, 2, 3].map(seat)}</View>
        <Text style={st.rules}>6 aane par goti bahar nikalti hai. Jo pehle chaaron goti ghar pahunchaye, wo jeetega.</Text>
      </View>
      {ludoPotStrip(game)}
      {!inGame && players.length < 4 && <TableButton title={game.stake ? `${game.stake} coins dekar baitho` : 'Seat lo'} disabled={busy} onPress={() => ludoAct('ludo-join')} />}
      {isHost && players.length < 4 && !game.stake && <TableButton title="Computer player bithao" quiet disabled={busy} onPress={() => ludoAct('ludo-bot')} />}
      {isHost ? <TableButton title={players.length >= 2 ? 'Game shuru karo' : 'Kam se kam 2 players chahiye'} disabled={busy || players.length < 2} onPress={() => ludoAct('ludo-start')} /> : <Text style={st.note}>Host game shuru karega. Room ke log khali seat le sakte hain.</Text>}
      {ludoLeaveButton(ctx)}
    </View>;
  }

  const status = game.status === 'finished' ? (game.winnerId === user?.id ? 'Aap jeet gaye' : `${winner ? nameOf(winner) : 'Koi nahi'} jeeta`)
    : game.status === 'cancelled' ? 'Game cancel ho gaya'
    : myTurn ? (game.phase === 'roll' ? 'Aapki baari' : 'Goti chuno') : `${turnP ? nameOf(turnP) : 'Player'} ki baari`;
  const hint = game.status !== 'playing' ? game.log?.[0] : canRoll ? 'Dice pe tap karo' : myTurn ? 'Jo goti upar-neeche ho rahi hai, use tap karo' : game.log?.[0];
  return <View style={{ gap: 12 }}>
    <View style={st.players}>{players.map(p => { const col = game.colors?.[p.id]; const home = (game.tokens?.[p.id] || []).filter((x: number) => x === 56).length; const on = game.turn === p.id && game.status === 'playing'; const out = (game.out || []).includes(p.id);
      return <View key={p.id} style={[st.player, { backgroundColor: on ? LUDO_SOFT[col] : 'white', borderLeftColor: LUDO[col] || c.line, opacity: out ? .5 : 1 }]}>
        <Photo uri={p.photo} name={p.name} size={32} />
        <View style={{ flexShrink: 1, gap: 4 }}><Text style={st.playerName} numberOfLines={1}>{nameOf(p)}</Text>{out ? <Text style={st.playerSub}>Chhod diya</Text> : <HomeDots n={home} color={col} />}</View>
      </View>; })}</View>
    {ludoPotStrip(game)}
    {ludoResultCard(ctx)}
    <LudoBoard g={game} me={user?.id} size={boardSize} onToken={i => ludoAct('ludo-move', { token: i })} />
    <Pressable accessibilityRole="button" accessibilityLabel={canRoll ? 'Roll the dice' : 'Dice'} disabled={!canRoll || busy} onPress={() => ludoAct('roll')} style={st.bar}>
      <View style={[st.tray, canRoll && { borderColor: TABLE.woodLight }]}><Dice value={game.dice} size={54} skin={game.skins?.[game.turn]?.dice} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{turnP && game.status === 'playing' && <Pawn color={game.colors?.[turnP.id]} size={16} />}<Text style={st.status}>{status}</Text></View>
        {!!hint && <Text style={st.hint} numberOfLines={2}>{hint}</Text>}
      </View>
    </Pressable>
    {game.log?.length > 1 && <View style={{ gap: 2, paddingHorizontal: 4 }}>{game.log.slice(1, 4).map((l: string, k: number) => <Text key={k} style={[st.hint, { opacity: 1 - k * .25 }]}>{l}</Text>)}</View>}
    {game.status === 'finished' && <TableButton title={game.stake ? `Phir khelo (${game.stake} coins)` : 'Phir khelo'} onPress={() => act(async () => { setGame(await api('/games/ludo', 'POST', { roomId: game.roomId, stake: game.stake || 0 })); })} />}
    {ludoLeaveButton(ctx)}
  </View>;
}

const st = StyleSheet.create({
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
  players: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  player: { width: '48.6%', flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, borderLeftWidth: 4, borderWidth: 1, borderColor: c.line },
  playerName: { fontSize: 14.5, fontWeight: '800', color: TABLE.ink },
  playerSub: { fontSize: 12, color: c.muted },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: 'white', borderRadius: 14, padding: 10, borderWidth: 1, borderColor: c.line },
  tray: { width: 76, height: 76, borderRadius: 14, backgroundColor: TABLE.felt, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: TABLE.feltDark },
  status: { fontSize: 17, fontWeight: '800', color: TABLE.ink },
  hint: { fontSize: 13.5, color: c.muted, lineHeight: 19 },
});
