// Room music: someone on a seat picks a song from their phone, it is uploaded once, and every phone in the room plays it
// from the same point. The pill under the room header shows the song; the person playing it can pause or stop it,
// and anyone can mute it on their own phone.
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import { mediaUrl, uploadMedia } from '../media';

type Row = Record<string, any>;
type Api = (path: string, method?: string, body?: Row) => Promise<any>;

/** Opens the phone's files, uploads the chosen song and starts it in the room. */
export async function pickAndPlaySong(api: Api, token: string, roomId: string) {
  const res = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.[0]) return null;
  const f = res.assets[0];
  if ((f.size || 0) > 20 * 1024 * 1024) throw new Error('Songs up to 20 MB please.');
  const up = await uploadMedia(token, { uri: f.uri, mime: f.mimeType, name: f.name }, 'audio');
  return api(`/rooms/${roomId}/music`, 'POST', { mediaId: up.id });
}

export default function RoomMusic({ room, api, canDj, onError }: { room: Row; api: Api; canDj: boolean; onError: (m: string) => void }) {
  const music = room?.music as Row | null; const player = useRef<AudioPlayer | null>(null); const [muted, setMuted] = useState(false);
  useEffect(() => {
    if (!music) return;
    let p: AudioPlayer | null = null;
    try { p = createAudioPlayer({ uri: mediaUrl(music.url) }); player.current = p; } catch { return; }
    return () => { try { p?.pause(); p?.remove(); } catch {} if (player.current === p) player.current = null; };
  }, [music?.mediaId]);
  useEffect(() => {
    const p = player.current; if (!p || !music) return;
    try {
      p.muted = muted;
      if (music.paused) { p.pause(); return; }
      const at = Math.max(0, (music.position || 0) + (Date.now() - music.startedAt) / 1000);
      p.seekTo(at).catch(() => {}); p.play();
    } catch {}
  }, [music?.mediaId, music?.paused, music?.startedAt, muted]);
  if (!music) return null;
  const control = (action: string) => api(`/rooms/${room.id}/music/control`, 'POST', { action }).catch((e: any) => onError(e.message));
  return <View style={st.pill}>
    <MaterialCommunityIcons name={music.paused ? 'music-note-off' : 'music-note'} size={16} color="#FFE08A" />
    <View style={{ flex: 1 }}><Text style={st.name} numberOfLines={1}>{music.name}</Text><Text style={st.by} numberOfLines={1}>{music.paused ? 'Paused' : 'Playing'} · {music.byName}</Text></View>
    <Pressable accessibilityLabel={muted ? 'Unmute music' : 'Mute music'} onPress={() => setMuted(!muted)} style={st.btn}><Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={17} color="white" /></Pressable>
    {canDj && <Pressable accessibilityLabel={music.paused ? 'Resume music' : 'Pause music'} onPress={() => control(music.paused ? 'resume' : 'pause')} style={st.btn}><Ionicons name={music.paused ? 'play' : 'pause'} size={17} color="white" /></Pressable>}
    {canDj && <Pressable accessibilityLabel="Stop music" onPress={() => control('stop')} style={st.btn}><Ionicons name="stop" size={16} color="white" /></Pressable>}
  </View>;
}

const st = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginTop: 6, paddingLeft: 12, paddingRight: 4, paddingVertical: 4, borderRadius: 20, backgroundColor: '#00000044', borderWidth: .5, borderColor: '#FFE08A55' },
  name: { color: 'white', fontSize: 13, fontWeight: '800' },
  by: { color: '#FFFFFFAA', fontSize: 11 },
  btn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF1A' },
});
