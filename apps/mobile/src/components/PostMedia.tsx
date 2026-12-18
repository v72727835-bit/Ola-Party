// Photos and videos on Moments posts, the full-screen photo viewer, and the attachment strip in the composer.
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import { mediaUrl } from '../media';

type M = { id?: string; kind?: string; url?: string; uri?: string; [k: string]: any };

function PostVideo({ uri, height }: { uri: string; height: number }) {
  const player = useVideoPlayer(uri, p => { p.loop = true; p.muted = false; });
  return <VideoView player={player} style={{ width: '100%', height, backgroundColor: '#000' }} contentFit="contain" nativeControls />;
}

/** One photo on a post: shown whole at its own shape (tall photos up to 4:5), never cut to a fixed box. */
function SinglePhoto({ uri, width }: { uri: string; width: number }) {
  const [ratio, setRatio] = useState(0.8);
  const h = width / Math.max(0.8, Math.min(ratio, 1.91));
  return <Image source={{ uri }} onLoad={e => { const { width: w, height: hh } = e.source || {}; if (w && hh) setRatio(w / hh); }} style={{ width, height: h, backgroundColor: '#eee' }} contentFit={ratio < 0.8 ? 'cover' : 'contain'} transition={150} />;
}

export function PostMedia({ media, onDoubleTap }: { media: M[]; onDoubleTap?: () => void }) {
  const { width } = useWindowDimensions(); const [open, setOpen] = useState<string | null>(null);
  if (!media?.length) return null;
  const video = media.find(m => m.kind === 'video'); const photos = media.filter(m => m.kind === 'image');
  const full = Math.min(width, 560) - 28; /* edge to edge inside the post card */ const cols = photos.length === 1 ? 1 : photos.length === 2 || photos.length === 4 ? 2 : 3; const cell = (full - (cols - 1) * 4) / cols;
  let last = 0;
  const tap = (uri: string) => { const t = Date.now(); if (t - last < 300 && onDoubleTap) { onDoubleTap(); last = 0; return; } last = t; setTimeout(() => { if (last === t) setOpen(uri); }, 300); };
  return <View style={{ gap: 4, marginBottom: 10, marginHorizontal: -14 }}>
    {video && <PostVideo uri={mediaUrl(video.url || video.uri)} height={full * .75} />}
    {!!photos.length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
      {photos.map((p, i) => { const uri = mediaUrl(p.url || p.uri); return <Pressable key={p.id || i} accessibilityRole="imagebutton" accessibilityLabel="Open photo" onPress={() => tap(uri)}>
        {cols === 1 ? <SinglePhoto uri={uri} width={full} /> : <Image source={{ uri }} style={{ width: cell, height: cell, backgroundColor: '#eee' }} contentFit="cover" transition={150} />}
      </Pressable>; })}
    </View>}
    <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
      <Pressable style={st.viewer} onPress={() => setOpen(null)}>
        {open && <Image source={{ uri: open }} style={{ width: '100%', height: '80%' }} contentFit="contain" />}
        <View style={st.close}><Ionicons name="close" size={26} color="white" /></View>
      </Pressable>
    </Modal>
  </View>;
}

export function AttachStrip({ items, onRemove }: { items: M[]; onRemove: (i: number) => void }) {
  if (!items.length) return null;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
    {items.map((m, i) => <View key={i} style={{ width: 72, height: 72 }}>
      {m.kind === 'video' ? <View style={[st.thumb, { backgroundColor: '#1d1830', alignItems: 'center', justifyContent: 'center' }]}><Ionicons name="videocam" size={26} color="white" /></View>
        : <Image source={{ uri: m.uri || mediaUrl(m.url) }} style={st.thumb} contentFit="cover" />}
      <Pressable accessibilityLabel="Remove attachment" onPress={() => onRemove(i)} style={st.remove}><Ionicons name="close" size={14} color="white" /></Pressable>
    </View>)}
  </View>;
}

const st = StyleSheet.create({
  viewer: { flex: 1, backgroundColor: '#000000F0', alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', top: 44, right: 18, padding: 6 },
  thumb: { width: 72, height: 72, borderRadius: 12 },
  remove: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: '#000000CC', alignItems: 'center', justifyContent: 'center' },
});
