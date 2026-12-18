// Small shared pieces for the "Live Party" features: VIP ID badge, gift counter, voice messages,
// room-invite and photo-update cards in chat.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { createAudioPlayer, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, RecordingPresets, type AudioPlayer } from 'expo-audio';
import { Photo } from '../components/ui';
import { mediaUrl } from '../media';
import { shortId } from '../utils';
import { c } from '../theme';
import { Item } from '../types';

/** 1234 -> "1.2k", 20500 -> "20k+". */
export const fmtCount = (n = 0) => n >= 1e6 ? `${Math.floor(n / 1e5) / 10}M+` : n >= 10000 ? `${Math.floor(n / 1000)}k+` : n >= 1000 ? `${Math.floor(n / 100) / 10}k` : String(n);

/** The VIP ID pill: "VIP 3 | ID 2097083641" in the badge's colours. Shown next to Lv on profiles and in chat. */
export function IdBadge({ badge, userId, small }: { badge?: Item | null; userId?: string; small?: boolean }) {
  if (!badge) return null;
  const light = badge.id === 'vip-silver' || badge.id === 'vip-gold' || badge.id === 'vip-3';
  const ink = light ? '#3A2A00' : 'white';
  return <LinearGradient colors={badge.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[st.badge, small && { paddingVertical: 1, paddingHorizontal: 6 }]}>
    <Text style={[st.badgeLabel, { color: ink }, small && { fontSize: 9 }]}>{badge.label}</Text>
    {!!userId && <><View style={[st.badgeBar, { backgroundColor: ink }]} /><Text style={[st.badgeId, { color: ink }, small && { fontSize: 9 }]}>ID {shortId(userId)}</Text></>}
  </LinearGradient>;
}

/** Total gifts received, for profiles and seats ("20k+"). */
export function GiftCount({ n, dark }: { n?: number; dark?: boolean }) {
  if (!n) return null;
  return <View style={[st.gifts, dark && { backgroundColor: '#0000004D' }]}><Ionicons name="gift" size={10} color={dark ? '#FFD86B' : '#E8890C'} /><Text style={[st.giftsText, dark && { color: '#FFE9A8' }]}>{fmtCount(n)}</Text></View>;
}

/** Hold-free voice recorder: tap to start, tap again to send, X to cancel. */
export function VoiceRecorder({ onSend, disabled }: { onSend: (file: { uri: string; mime: string; name: string }, seconds: number) => Promise<void> | void; disabled?: boolean }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [rec, setRec] = useState(false); const [secs, setSecs] = useState(0); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const started = useRef(0); const timer = useRef<any>(null);
  useEffect(() => () => clearInterval(timer.current), []);
  const start = async () => {
    setErr('');
    try {
      const p = await requestRecordingPermissionsAsync(); if (!p.granted) { setErr('Allow the microphone to send voice messages'); return; }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync(); recorder.record(); started.current = Date.now(); setSecs(0); setRec(true);
      timer.current = setInterval(() => { const s = Math.floor((Date.now() - started.current) / 1000); setSecs(s); if (s >= 120) stop(true); }, 250);
    } catch (e: any) { setErr(e?.message || 'Could not start recording'); }
  };
  const stop = async (send: boolean) => {
    clearInterval(timer.current); setRec(false);
    try {
      await recorder.stop(); await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
      const seconds = (Date.now() - started.current) / 1000; const uri = recorder.uri;
      if (!send || !uri) return; if (seconds < 1) { setErr('Hold on a little longer'); return; }
      const web = Platform.OS === 'web';
      setBusy(true); await onSend({ uri, mime: web ? 'audio/webm' : 'audio/mp4', name: web ? 'voice.webm' : 'voice.m4a' }, seconds);
    } catch (e: any) { setErr(e?.message || 'Could not send the voice message'); } finally { setBusy(false); }
  };
  if (busy) return <View style={st.micBtn}><ActivityIndicator size="small" color={c.brand} /></View>;
  if (rec) return <View style={st.recBar}>
    <Pressable accessibilityLabel="Cancel voice message" onPress={() => stop(false)} hitSlop={8}><Ionicons name="close" size={20} color={c.muted} /></Pressable>
    <View style={st.recDot} /><Text style={st.recText}>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</Text>
    <Pressable accessibilityLabel="Send voice message" onPress={() => stop(true)} style={st.recSend}><Ionicons name="arrow-up" size={18} color="white" /></Pressable>
  </View>;
  return <View><Pressable accessibilityLabel="Record a voice message" disabled={disabled} onPress={start} style={st.micBtn}><Ionicons name="mic" size={20} color={c.brand} /></Pressable>{!!err && <Text style={st.err} numberOfLines={2}>{err}</Text>}</View>;
}

let playing: AudioPlayer | null = null;
/** A voice message bubble with play/pause and length. */
export function VoiceBubble({ url, duration, mine }: { url: string; duration?: number; mine?: boolean }) {
  const [on, setOn] = useState(false); const ref = useRef<AudioPlayer | null>(null);
  useEffect(() => () => { ref.current?.remove(); if (playing === ref.current) playing = null; }, []);
  const toggle = () => {
    if (!ref.current) { ref.current = createAudioPlayer({ uri: mediaUrl(url) }); ref.current.addListener('playbackStatusUpdate', (s: any) => { if (s.didJustFinish) { setOn(false); ref.current?.seekTo(0).catch(() => {}); } }); }
    if (on) { ref.current.pause(); setOn(false); return; }
    if (playing && playing !== ref.current) playing.pause(); playing = ref.current; ref.current.play(); setOn(true);
  };
  const col = mine ? 'white' : c.brand; const bars = [6, 12, 9, 16, 10, 14, 7, 12, 8, 15, 10, 6];
  return <Pressable accessibilityRole="button" accessibilityLabel={on ? 'Pause voice message' : 'Play voice message'} onPress={toggle} style={st.voice}>
    <Ionicons name={on ? 'pause' : 'play'} size={18} color={col} />
    <View style={st.wave}>{bars.map((h, i) => <View key={i} style={{ width: 3, height: h, borderRadius: 2, backgroundColor: col, opacity: on ? 1 : .7 }} />)}</View>
    <Text style={{ color: col, fontSize: 12, fontWeight: '700' }}>{duration || 1}"</Text>
  </Pressable>;
}

/** "Join the channel to chat!" card for a room invitation. Tap Enter to go straight into the room. */
export function RoomInviteCard({ m, mine, onEnter }: { m: Item; mine: boolean; onEnter: () => void }) {
  return <View style={[st.card, { alignSelf: mine ? 'flex-end' : 'flex-start' }]}>
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
      <Photo uri={m.roomCover} name={m.roomTitle} size={48} radius={12} />
      <View style={{ flex: 1 }}><Text style={st.cardTitle} numberOfLines={1}>{m.roomTitle}</Text><Text style={st.cardSub} numberOfLines={2}>Join the channel to chat! {m.roomMode === 'video' ? 'Live video room' : 'Voice party room'} · ID {m.roomCode}</Text></View>
    </View>
    {!mine && <Pressable accessibilityRole="button" accessibilityLabel={`Enter ${m.roomTitle}`} onPress={onEnter} style={st.enter}><Text style={st.enterText}>Enter</Text></Pressable>}
    {mine && <Text style={[st.cardSub, { textAlign: 'right', marginTop: 6 }]}>Invitation sent</Text>}
  </View>;
}

/** A friend changed their profile photo: shows the photo with a Like button. */
export function PhotoUpdateCard({ m, mine, liked, onLike, onOpen }: { m: Item; mine: boolean; liked: boolean; onLike: () => void; onOpen: () => void }) {
  return <View style={[st.card, { alignSelf: mine ? 'flex-end' : 'flex-start', flexDirection: 'row', gap: 10, alignItems: 'center' }]}>
    <Pressable onPress={onOpen}><Photo uri={m.photo} name="Photo" size={64} radius={10} /></Pressable>
    <Text style={[st.cardSub, { flex: 1, color: c.text, fontSize: 13 }]}>{m.text}</Text>
    {!mine && <Pressable accessibilityRole="button" accessibilityLabel={liked ? 'Unlike photo' : 'Like photo'} onPress={onLike} style={[st.like, liked && { backgroundColor: '#FF2E74' }]}><Ionicons name={liked ? 'heart' : 'heart-outline'} size={18} color={liked ? 'white' : '#FF2E74'} /></Pressable>}
  </View>;
}

const st = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, borderWidth: StyleSheet.hairlineWidth, borderColor: '#FFFFFF80' },
  badgeLabel: { fontSize: 10, fontWeight: '900', letterSpacing: .3 }, badgeBar: { width: 1, height: 10, opacity: .5 }, badgeId: { fontSize: 10, fontWeight: '700' },
  gifts: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#FFF3DC', borderRadius: 9, paddingHorizontal: 6, paddingVertical: 1 }, giftsText: { color: '#A15C00', fontSize: 10, fontWeight: '800' },
  micBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF0F5', marginRight: 6 },
  recBar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFF0F5', borderRadius: 20, paddingHorizontal: 10, height: 38, marginRight: 6 },
  recDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#E5484D' }, recText: { color: c.ink, fontWeight: '800', fontVariant: ['tabular-nums'], minWidth: 34 },
  recSend: { width: 28, height: 28, borderRadius: 14, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' },
  err: { position: 'absolute', bottom: 42, left: 0, width: 200, color: c.red, fontSize: 11 },
  voice: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 130 }, wave: { flexDirection: 'row', alignItems: 'center', gap: 2, flex: 1 },
  card: { backgroundColor: 'white', borderRadius: 16, padding: 12, width: 260, borderWidth: 1, borderColor: '#F0ECF7', shadowColor: '#000', shadowOpacity: .05, shadowRadius: 6, elevation: 1 },
  cardTitle: { color: c.ink, fontWeight: '800', fontSize: 14 }, cardSub: { color: c.muted, fontSize: 12, marginTop: 2 },
  enter: { alignSelf: 'flex-end', marginTop: 10, backgroundColor: '#FFD43B', borderRadius: 14, paddingHorizontal: 22, paddingVertical: 7 }, enterText: { color: '#3A2A00', fontWeight: '900' },
  like: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: '#FF2E74', alignItems: 'center', justifyContent: 'center' },
});
