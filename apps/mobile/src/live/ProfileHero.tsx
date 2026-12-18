// Profile photo with a like heart (point 22), full-size photo view that records a "viewed your photo" visit (23),
// level + VIP ID + total gifts under the name (21, 26, 35), and the share button (27).
import React, { useEffect, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Level, Photo } from '../components/ui';
import { API_HOST } from '../theme';
import { shortId } from '../utils';
import { Item } from '../types';
import type { AppCtx } from '../state/context';
import { GiftCount, IdBadge, fmtCount } from './LiveParts';
import { openShare } from './ShareSheet';

const full = (uri?: string) => !uri ? '' : uri.startsWith('/') ? API_HOST + uri : uri;

/** Big profile photo viewer. */
export function PhotoViewer({ uri, onClose }: { uri: string; onClose: () => void }) {
  return <Modal transparent animationType="fade" visible onRequestClose={onClose}><Pressable accessibilityLabel="Close photo" onPress={onClose} style={st.viewer}><Image source={{ uri: full(uri) }} resizeMode="contain" style={{ width: '100%', height: '80%' }} /><Ionicons name="close-circle" size={34} color="white" style={{ position: 'absolute', top: 50, right: 20 }} /></Pressable></Modal>;
}

export function ProfileHero({ ctx, p, self }: { ctx: AppCtx; p: Item; self?: boolean }) {
  const { api } = ctx;
  const [social, setSocial] = useState<Item>({ photoLikes: p.photoLikes || 0, likedByMe: false, giftsReceived: p.giftsReceived || 0 });
  const [view, setView] = useState(false);
  useEffect(() => { api(`/users/${p.id}/social`).then(setSocial).catch(() => {}); }, [p.id, p.photo]);
  const like = async () => { if (self) return; const on = !social.likedByMe; setSocial((x: Item) => ({ ...x, likedByMe: on, photoLikes: Math.max(0, x.photoLikes + (on ? 1 : -1)) })); try { const r = await api(`/users/${p.id}/photo-like`, on ? 'POST' : 'DELETE', {}); setSocial((x: Item) => ({ ...x, likedByMe: r.liked, photoLikes: r.likes })); } catch (e: any) { ctx.setError(e.message); } };
  const openPhoto = () => { if (!p.photo) return; setView(true); if (!self) api(`/users/${p.id}/photo-view`, 'POST', {}).catch(() => {}); };
  return <View style={{ alignItems: 'center', gap: 6 }}>
    <View>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel="View profile photo" onPress={openPhoto}><Photo uri={p.photo} name={p.name} size={84} ring ringColors={['#FFFFFF', '#FFE08A']} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={self ? `${social.photoLikes} likes on your photo` : social.likedByMe ? 'Unlike profile photo' : 'Like profile photo'} onPress={like} style={st.heart}>
        <Ionicons name={social.likedByMe || self ? 'heart' : 'heart-outline'} size={15} color="#FF2E74" />{social.photoLikes > 0 && <Text style={st.heartText}>{fmtCount(social.photoLikes)}</Text>}
      </Pressable>
    </View>
    <View style={[st.row, { marginTop: 4 }]}><Text style={st.name} numberOfLines={1}>{p.name}</Text><Level level={p.level} gender={p.gender} /></View>
    <View style={st.row}><IdBadge badge={p.idBadge} userId={p.id} />{!p.idBadge && <Text style={st.id}>ID: {shortId(p.id)}</Text>}<GiftCount n={social.giftsReceived} dark /></View>
    <Pressable accessibilityRole="button" accessibilityLabel="Share profile" onPress={() => openShare({ kind: 'user', user: p })} style={st.share}><Ionicons name="share-social" size={13} color="white" /><Text style={st.shareText}>Share</Text></Pressable>
    {view && <PhotoViewer uri={p.photo} onClose={() => setView(false)} />}
  </View>;
}

const st = StyleSheet.create({
  viewer: { flex: 1, backgroundColor: '#000000EE', alignItems: 'center', justifyContent: 'center' },
  heart: { position: 'absolute', right: -6, bottom: -2, flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: 'white', borderRadius: 12, paddingHorizontal: 6, paddingVertical: 3, shadowColor: '#000', shadowOpacity: .15, shadowRadius: 4, elevation: 2 },
  heartText: { color: '#FF2E74', fontSize: 10, fontWeight: '900' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'center' },
  name: { color: 'white', fontSize: 19, fontWeight: '900', maxWidth: 220 }, id: { color: '#FFFFFFCC', fontSize: 12 },
  share: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFFFFF33', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, marginTop: 2 }, shareText: { color: 'white', fontSize: 11, fontWeight: '800' },
});
