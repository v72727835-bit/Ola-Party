import { openShare } from '../live/ShareSheet';
import * as ImagePicker from 'expo-image-picker';
import { saveSessionData } from '../session';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Item } from '../types';
import type { AppState } from './context';

// Values and actions PartyApp computes once the saved session has loaded.
export function deriveApp(app: AppState) {
  const {
    act, api, conversations, filteredRooms, homeTab, loadCatalog, navigate, notifUnread, recipient, room,
    seatedIds, setBirthday, setDescription, setError, setGender, setHometown, setName, setNotice, setPage,
    setRecipient, setSheet, setTab, setTagsText, setToken, setUser, user, setRoom, setSupportMsgs, setSupportUnread, supportUnread
  } = app;
  const following: string[] = user?.following || [];
  const unread = conversations.filter(cv => cv.lastMessage && cv.lastMessage.fromId !== user?.id).length + notifUnread;
  const listRooms = filteredRooms.filter(r => homeTab !== 'Follow' || following.includes(r.ownerId) || r.members?.some((m: string) => following.includes(m)));
  const openGifts = () => { if (!recipient || !room?.members?.includes(recipient)) setRecipient(seatedIds.find(id => id !== user?.id) || room?.members?.find((m: string) => m !== user?.id) || ''); setSheet('gift'); };
  const toggleFollow = (id: string) => act(async () => { const on = following.includes(id); await api(`/users/${id}/follow`, on ? 'DELETE' : 'POST', {}); setUser(prev => prev ? { ...prev, following: on ? (prev.following || []).filter((x: string) => x !== id) : [...(prev.following || []), id] } : prev); });
  const openEdit = () => { setName(user?.name || ''); setDescription(user?.bio || ''); setHometown(user?.hometown || ''); setBirthday(user?.birthday || ''); setGender(user?.gender || ''); setTagsText((user?.tags || []).join(', ')); navigate('edit-profile'); };
  const pickPhoto = () => act(async () => { const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: .35, base64: true }); if (res.canceled || !res.assets?.[0]?.base64) return; const a = res.assets[0]; const type = a.mimeType && /png|webp/.test(a.mimeType) ? a.mimeType : 'image/jpeg'; const data = `data:${type};base64,${a.base64}`; if (data.length > 590000) throw new Error('That photo is too large. Choose a smaller one or crop it.'); const u = await api('/me/photo', 'POST', { data }); setUser(prev => prev ? { ...prev, photo: u.photo } : prev); setNotice('Profile photo updated.'); });
  /** Picks a photo from the gallery as a data URL (JPEG, PNG or WebP), small enough for the API. */
  const pickImageData = async (aspect: [number, number]) => { const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect, quality: .35, base64: true }); if (res.canceled || !res.assets?.[0]?.base64) return null; const a = res.assets[0]; const type = a.mimeType && /png|webp/.test(a.mimeType) ? a.mimeType : 'image/jpeg'; const data = `data:${type};base64,${a.base64}`; if (data.length > 590000) throw new Error('That photo is too large. Choose a smaller one or crop it.'); return data; };
  /** Points 3 and 47: the room's own photo (shown in the room lists) and its background picture. */
  const pickRoomImage = (kind: 'cover' | 'background') => act(async () => { if (!room) return; const data = await pickImageData(kind === 'cover' ? [1, 1] : [9, 16]); if (!data) return; setRoom(await api(`/rooms/${room.id}/${kind}`, 'POST', { data })); setNotice(kind === 'cover' ? 'Room photo updated.' : 'Room background updated.'); });
  const clearRoomImage = (kind: 'cover' | 'background') => act(async () => { if (!room) return; setRoom(await api(`/rooms/${room.id}/${kind}`, 'DELETE', {})); });
  const openSupport = () => { navigate('support'); api('/me/support').then((d: Item) => { setSupportMsgs(d.messages || []); setSupportUnread(0); }).catch(() => {}); };
  const isMod = !!room && (room.ownerId === user?.id || (room.admins || []).includes(user?.id));
  const friendIds = new Set<string>([...(user?.following || []), ...(user?.followers || [])]);
  const knownConvs = conversations.filter(cv => friendIds.has(cv.user.id)); const strangerConvs = conversations.filter(cv => !friendIds.has(cv.user.id));
  const shareRoom = () => { if (room) openShare({ kind: 'room', room }); };
  const banners = [
    { title: 'Antakshari Mahamuqabla', sub: 'Teams of 4. Winner gets the Crown badge.', cta: 'See events', colors: ['#FF2E74', '#8B3DFF'] as [string, string], go: () => loadCatalog('events') },
    { title: 'Daily rewards are live', sub: 'Check in, send a gift, earn free coins.', cta: 'Claim now', colors: ['#00B89C', '#3D7BFF'] as [string, string], go: () => loadCatalog('tasks') },
    { title: 'Find your family', sub: 'Join a crew and climb the family rankings.', cta: 'Explore', colors: ['#FFB21C', '#FF2E74'] as [string, string], go: () => loadCatalog('families') },
  ];
  const saveSession = async (data: Item) => { await saveSessionData({ token: data.token, user: data.user }); setError(''); setNotice(''); setUser(data.user); setToken(data.token); setTab('Party'); setPage(''); };

  return {
    ...app,
    pickRoomImage, clearRoomImage, openSupport,
    following, unread, listRooms, openGifts, toggleFollow, openEdit, pickPhoto, isMod, friendIds, knownConvs,
    strangerConvs, shareRoom, banners, saveSession,
  };
}
