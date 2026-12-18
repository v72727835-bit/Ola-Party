// One share sheet for the whole app (point 27): rooms, live, camera rooms, profiles, messages and the app itself.
// Top: Party App friends (rooms: friends and people you follow get an invitation card that opens the room).
// Bottom: WhatsApp, Facebook, Messenger, Copy/More through the phone's own share menu.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Photo } from '../components/ui';
import { API_HOST, c } from '../theme';
import { firstName } from '../utils';
import { Item } from '../types';

export type ShareTarget = { kind: 'room'; room: Item } | { kind: 'user'; user: Item } | { kind: 'app' };
type Listener = (t: ShareTarget | null) => void;
const listeners = new Set<Listener>();
/** Opens the share sheet from anywhere. */
export const openShare = (t: ShareTarget) => listeners.forEach(l => l(t));

export const shareLink = (t: ShareTarget) => t.kind === 'room' ? `${API_HOST}/r/${t.room.code || t.room.id}` : t.kind === 'user' ? `${API_HOST}/u/${t.user.id}` : API_HOST + '/r/app';
export const shareText = (t: ShareTarget) => t.kind === 'room'
  ? `Join me in "${t.room.title}" on Party App. Room ID: ${t.room.code || t.room.id}`
  : t.kind === 'user' ? `Say hi to ${t.user.name} on Party App!` : 'Join me on Party App: live voice rooms, real people, good vibes.';

export default function ShareSheet({ api, selfId }: { api: (path: string, method?: string, body?: Item) => Promise<any>; selfId?: string }) {
  const [target, setTarget] = useState<ShareTarget | null>(null);
  const [people, setPeople] = useState<Item[] | null>(null); const [sent, setSent] = useState<Record<string, boolean>>({}); const [err, setErr] = useState(''); const [sending, setSending] = useState('');
  useEffect(() => { const l: Listener = t => setTarget(t); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  useEffect(() => {
    if (!target) return; setPeople(null); setSent({}); setErr('');
    const load = target.kind === 'room' ? api(`/rooms/${target.room.id}/invitees`) : selfId ? api(`/users/${selfId}/relations?type=friends`) : Promise.resolve([]);
    load.then((list: Item[]) => { setPeople(list); setSent(Object.fromEntries(list.filter(p => p.invited).map(p => [p.id, true]))); }).catch((e: any) => { setPeople([]); setErr(e.message); });
  }, [target]);
  if (!target) return null;
  const msg = shareText(target); const link = shareLink(target); const full = `${msg}\n${link}`;
  const close = () => setTarget(null);
  const invite = async (p: Item) => {
    if (sending || sent[p.id]) return; setSending(p.id); setErr('');
    try { if (target.kind === 'room') await api(`/rooms/${target.room.id}/invite`, 'POST', { userIds: [p.id] }); else await api(`/users/${p.id}/messages`, 'POST', { text: full }); setSent(x => ({ ...x, [p.id]: true })); }
    catch (e: any) { setErr(e.message); } finally { setSending(''); }
  };
  const open = async (url: string) => { try { await Linking.openURL(url); } catch { Share.share({ message: full }).catch(() => {}); } };
  const apps: { key: string; label: string; icon: any; mci?: boolean; bg: string; go: () => void }[] = [
    { key: 'wa', label: 'WhatsApp', icon: 'whatsapp', mci: true, bg: '#25D366', go: () => open(`whatsapp://send?text=${encodeURIComponent(full)}`) },
    { key: 'fb', label: 'Facebook', icon: 'facebook', mci: true, bg: '#1877F2', go: () => open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}&quote=${encodeURIComponent(msg)}`) },
    { key: 'ms', label: 'Messenger', icon: 'facebook-messenger', mci: true, bg: '#A033FF', go: () => open(`fb-messenger://share?link=${encodeURIComponent(link)}`) },
    { key: 'tg', label: 'Telegram', icon: 'send', bg: '#2AABEE', go: () => open(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(msg)}`) },
    { key: 'more', label: 'More', icon: 'share-social', bg: '#FF9F1C', go: () => { Share.share({ message: full, url: link }).catch(() => {}); } },
  ];
  const title = target.kind === 'room' ? 'Invite to join the channel' : target.kind === 'user' ? `Share ${firstName(target.user.name)}’s profile` : 'Share Party App';
  return <Modal transparent animationType="slide" visible onRequestClose={close}>
    <Pressable accessibilityLabel="Close share" style={st.scrim} onPress={close} />
    <View style={st.sheet}>
      <View style={st.head}><Text style={st.title}>{title}</Text><Pressable accessibilityLabel="Close" hitSlop={10} onPress={close}><Ionicons name="close" size={22} color={c.ink} /></Pressable></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingVertical: 6 }}>
        {apps.map(a => <Pressable key={a.key} accessibilityRole="button" accessibilityLabel={`Share on ${a.label}`} onPress={a.go} style={st.app}><View style={[st.appIcon, { backgroundColor: a.bg }]}>{a.mci ? <MaterialCommunityIcons name={a.icon} size={24} color="white" /> : <Ionicons name={a.icon} size={22} color="white" />}</View><Text style={st.appLabel}>{a.label}</Text></Pressable>)}
      </ScrollView>
      <Text style={st.section}>{target.kind === 'room' ? 'Friends and people you follow' : 'Party App friends'}</Text>
      {!!err && <Text style={st.err}>{err}</Text>}
      {people === null ? <ActivityIndicator style={{ marginVertical: 20 }} color={c.brand} /> : <ScrollView style={{ maxHeight: 300 }}>
        {people.map(p => <View key={p.id} style={st.person}>
          <Photo uri={p.photo} name={p.name} size={42} />
          <View style={{ flex: 1 }}><Text style={st.name} numberOfLines={1}>{p.name}</Text><Text style={st.sub}>{p.inRoom === true ? 'Already in this room' : p.friend ? 'Followed each other' : target.kind === 'room' ? 'You follow' : 'Friend'}</Text></View>
          <Pressable accessibilityRole="button" disabled={!!sent[p.id] || p.inRoom === true} onPress={() => invite(p)} style={[st.notify, (sent[p.id] || p.inRoom === true) && { backgroundColor: '#EEE' }]}>{sending === p.id ? <ActivityIndicator size="small" color="#3A2A00" /> : <Text style={[st.notifyText, (sent[p.id] || p.inRoom === true) && { color: c.faint }]}>{sent[p.id] ? 'Sent' : target.kind === 'room' ? 'Invite' : 'Send'}</Text>}</Pressable>
        </View>)}
        {!people.length && <Text style={[st.sub, { textAlign: 'center', marginVertical: 16 }]}>{target.kind === 'room' ? 'Follow people to invite them to your room.' : 'Make friends by following each other.'}</Text>}
      </ScrollView>}
    </View>
  </Modal>;
}

const st = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: '#0008' },
  sheet: { backgroundColor: 'white', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, paddingBottom: 30, gap: 10 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, title: { color: '#E8890C', fontSize: 16, fontWeight: '900' },
  app: { alignItems: 'center', gap: 5, width: 62 }, appIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' }, appLabel: { fontSize: 11, color: c.text },
  section: { color: c.ink, fontWeight: '800', fontSize: 13, marginTop: 4 }, err: { color: c.red, fontSize: 12 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }, name: { color: c.ink, fontWeight: '700', fontSize: 14 }, sub: { color: c.muted, fontSize: 11 },
  notify: { backgroundColor: '#FFD43B', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6, minWidth: 64, alignItems: 'center' }, notifyText: { color: '#3A2A00', fontWeight: '800', fontSize: 12 },
});
