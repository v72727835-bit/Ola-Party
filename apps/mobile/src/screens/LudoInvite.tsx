// Ludo invites: the "Invite friends" button on a table that is still filling up, and the invite card
// the friend gets in their messages, with a Join button that seats them at the table. Original Party App design.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Dice } from '../games/Ludo';
import { Coin, Photo } from '../components/ui';
import { c } from '../theme';
import { Item } from '../types';
import type { AppCtx } from '../state/context';
import { LudoSeats } from './LudoEntry';
import { TableButton } from './LudoCoinPages';

/** Opens a Ludo table: moves to its room (leaving the room you were in), then shows the table. */
export async function enterLudoTable(ctx: AppCtx, g: Item) {
  const { api, navigate, room, setDm, setGame, setMessages, setRoom, stopAudio } = ctx;
  if (room && room.id !== g.roomId) { await api(`/rooms/${room.id}/leave`, 'POST', {}).catch(() => {}); await stopAudio(); }
  setRoom(await api(`/rooms/${g.roomId}`)); setDm(null); setMessages(await api(`/rooms/${g.roomId}/messages`)); setGame(g); navigate('game');
}

/** "Invite friends" on a table that still has open seats: pick people you follow, your followers or people in the room. */
export function LudoInviteButton({ ctx, game }: { ctx: AppCtx; game: Item }) {
  const { api } = ctx;
  const [open, setOpen] = useState(false); const [people, setPeople] = useState<Item[] | null>(null); const [err, setErr] = useState(''); const [sending, setSending] = useState('');
  useEffect(() => { if (!open) return; setPeople(null); setErr(''); api(`/games/${game.id}/ludo-invitees`).then(setPeople).catch((e: any) => { setPeople([]); setErr(e.message); }); }, [open, game.id]);
  const invite = (p: Item) => { if (sending) return; setSending(p.id); setErr('');
    api(`/games/${game.id}/ludo-invite`, 'POST', { userId: p.id }).then(() => setPeople(list => (list || []).map(x => x.id === p.id ? { ...x, invited: true } : x))).catch((e: any) => setErr(e.message)).finally(() => setSending('')); };
  return <>
    <TableButton quiet title="Invite friends" onPress={() => setOpen(true)} />
    <Modal transparent animationType="slide" visible={open} onRequestClose={() => setOpen(false)}>
      <Pressable accessibilityLabel="Close invites" style={st.scrim} onPress={() => setOpen(false)} />
      <View style={st.sheet}>
        <View style={st.sheetHead}><Text style={st.sheetTitle}>Invite to Ludo</Text><Pressable accessibilityLabel="Close" hitSlop={10} onPress={() => setOpen(false)}><Ionicons name="close" size={24} color={c.ink} /></Pressable></View>
        <Text style={st.sheetNote}>They get an invite in their messages and can take a seat with one tap{game.stake ? ` for ${game.stake} coins` : ''}.</Text>
        {!!err && <Text style={st.err}>{err}</Text>}
        {people === null ? <ActivityIndicator style={{ marginVertical: 24 }} color={c.brand} /> : <ScrollView style={{ maxHeight: 380 }}>
          {people.map(p => <View key={p.id} style={st.person}>
            <Photo uri={p.photo} name={p.name} size={42} />
            <View style={{ flex: 1 }}><Text style={st.name} numberOfLines={1}>{p.name}</Text>{p.inRoom && <Text style={st.sub}>In this room</Text>}</View>
            <Pressable accessibilityRole="button" accessibilityLabel={p.invited ? `${p.name} invited` : `Invite ${p.name}`} disabled={p.invited || !!sending} onPress={() => invite(p)} style={[st.inviteBtn, p.invited && st.invitedBtn]}>
              {sending === p.id ? <ActivityIndicator size="small" color="white" /> : <Text style={[st.inviteText, p.invited && { color: c.muted }]}>{p.invited ? 'Invited' : 'Invite'}</Text>}
            </Pressable>
          </View>)}
          {!people.length && !err && <Text style={st.sheetNote}>Follow people or bring them into the room, then you can invite them here.</Text>}
        </ScrollView>}
      </View>
    </Modal>
  </>;
}

/** Invite card in a direct message. It reads the table so the button always matches what is happening. */
export function LudoInviteCard({ ctx, m, mine }: { ctx: AppCtx; m: Item; mine: boolean }) {
  const { act, api, user } = ctx;
  const [g, setG] = useState<Item | null>(null); const [gone, setGone] = useState(false);
  useEffect(() => { api(`/games/${m.gameId}/ludo`).then(setG).catch(() => setGone(true)); }, [m.gameId]);
  const seated = !!g?.playerIds?.includes(user?.id) && !(g?.forfeited || []).includes(user?.id);
  const canJoin = !mine && !!g && g.status === 'waiting' && (g.players?.length || 0) < 4 && !seated;
  const label = gone || g?.roomGone || g?.cancelled ? 'Table closed' : !g ? '' : g.status === 'finished' ? 'Game over' : g.status === 'playing' ? 'Game started' : (g.players?.length || 0) >= 4 ? 'Table full' : mine ? 'Waiting for them' : '';
  const join = () => act(async () => { const joined = await api(`/games/${m.gameId}/ludo-accept`, 'POST', {}); await enterLudoTable(ctx, joined); });
  const openTable = () => act(async () => { await enterLudoTable(ctx, await api(`/games/${m.gameId}/ludo`)); });
  return <LinearGradient colors={['#145A4A', '#0E2E36']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.card}>
    <View style={st.cardTop}><Dice value={6} size={34} /><View style={{ flex: 1, gap: 2 }}><Text style={st.cardKicker}>LUDO INVITE</Text><Text style={st.cardText}>{m.text}</Text></View></View>
    {!!g && !gone && <View style={st.cardRow}><LudoSeats players={g.players} size={22} />{m.stake ? <Coin n={m.stake} dark /> : <Text style={st.free}>Free</Text>}</View>}
    {!!(g?.roomTitle || m.roomTitle) && <Text style={st.roomLine} numberOfLines={1}>{g?.roomTitle || m.roomTitle}</Text>}
    {canJoin ? <Pressable accessibilityRole="button" accessibilityLabel="Join this Ludo table" onPress={join} style={st.joinBtn}><Text style={st.joinText}>{m.stake ? `Join for ${m.stake} coins` : 'Join'}</Text></Pressable>
      : seated && g?.status !== 'finished' ? <Pressable accessibilityRole="button" accessibilityLabel="Open the Ludo table" onPress={openTable} style={st.joinBtn}><Text style={st.joinText}>Open table</Text></Pressable>
      : !!label && <Text style={st.done}>{label}</Text>}
  </LinearGradient>;
}

const st = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: '#0008' },
  sheet: { backgroundColor: 'white', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, paddingBottom: 30, gap: 10 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontSize: 19, fontWeight: '900', color: c.ink },
  sheetNote: { fontSize: 13.5, color: c.faint, lineHeight: 19 },
  err: { fontSize: 13.5, color: c.red },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderColor: c.line },
  name: { fontSize: 15, fontWeight: '800', color: c.ink },
  sub: { fontSize: 12, color: c.teal, fontWeight: '700' },
  inviteBtn: { minWidth: 84, alignItems: 'center', backgroundColor: '#1FA35B', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99 },
  invitedBtn: { backgroundColor: '#F1EFF5' },
  inviteText: { color: 'white', fontWeight: '900' },
  card: { borderRadius: 18, padding: 12, gap: 10, minWidth: 250, maxWidth: 300 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardKicker: { color: '#8FE3C2', fontWeight: '900', fontSize: 11, letterSpacing: 1 },
  cardText: { color: 'white', fontSize: 14, lineHeight: 19 },
  cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  free: { color: '#BFF5DD', fontWeight: '800', fontSize: 13 },
  roomLine: { color: '#FFFFFFB3', fontSize: 12.5 },
  joinBtn: { backgroundColor: '#F2B705', borderRadius: 99, paddingVertical: 10, alignItems: 'center' },
  joinText: { color: '#0E2E36', fontWeight: '900', fontSize: 15 },
  done: { color: '#FFFFFF99', fontWeight: '800', fontSize: 13, textAlign: 'center', paddingVertical: 4 },
});
