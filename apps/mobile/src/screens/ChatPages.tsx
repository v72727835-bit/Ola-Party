import React, { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { s } from '../styles';
import { Empty, Heading, Level, Photo } from '../components/ui';
import { brand, c } from '../theme';
import { ago } from '../utils';
import type { AppCtx } from '../state/context';
import { LudoInviteCard } from './LudoInvite';
import { BigEmoji, EmojiGrid, packOnly } from '../components/EmojiPack';
import { IdBadge, PhotoUpdateCard, RoomInviteCard, VoiceBubble, VoiceRecorder } from '../live/LiveParts';
import { openShare } from '../live/ShareSheet';
import { uploadMedia } from '../media';
import { Item } from '../types';

export function renderDm(ctx: AppCtx) {
  const { page } = ctx;
  if (!(page === 'dm')) return null;
  return <DmView ctx={ctx} />;
}

/** One-to-one chat: text, emoji, gifts, voice messages (mic), room invitations and photo-update cards. */
function DmView({ ctx }: { ctx: AppCtx }) {
  const {
    act, api, busy, dm, dmEmoji, setDmEmoji, messages, setMessages, navigate, openProfile, sendMessage, setGiftFromDm, setRecipient, setText, text, token, user, scrollRef, enterRoom
  } = ctx;
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const thread = messages.filter(m => (m.fromId === dm?.id && m.toId === user?.id) || (m.fromId === user?.id && m.toId === dm?.id));
  // Start at the newest message, and follow new ones.
  useEffect(() => { const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 60); return () => clearTimeout(t); }, [dm?.id, thread.length]);
  useEffect(() => { if (dm) api(`/users/${dm.id}/social`).then(x => setLiked(l => ({ ...l, [dm.id]: !!x.likedByMe }))).catch(() => {}); }, [dm?.id]);
  const like = (id: string) => act(async () => { const on = !liked[id]; await api(`/users/${id}/photo-like`, on ? 'POST' : 'DELETE', {}); setLiked(l => ({ ...l, [id]: on })); });
  const sendVoice = async (file: { uri: string; mime: string; name: string }, seconds: number) => { if (!dm) return; const up = await uploadMedia(token, file, 'audio'); const m = await api(`/users/${dm.id}/voice`, 'POST', { mediaId: up.id, duration: Math.round(seconds) }); setMessages(prev => prev.some(x => x.id === m.id) ? prev : [...prev, m]); };
  const openRoom = (m: Item) => act(async () => { const r = await api(`/rooms/${m.roomId}`); await enterRoom(r); });
  const bubble = (m: Item, mine: boolean) => {
    const body = m.kind === 'voice' ? <VoiceBubble url={m.url} duration={m.duration} mine={mine} /> : packOnly(m.text) ? <BigEmoji list={packOnly(m.text)!} size={52} /> : <Text style={[s.body, mine && { color: 'white' }]}>{m.text}</Text>;
    return mine ? <LinearGradient colors={brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.bubble, s.bubbleMine]}>{body}<Text style={[s.bubbleTime, { color: '#FFFFFFB3' }]}>{ago(m.createdAt)}</Text></LinearGradient> : <View style={s.bubble}>{body}<Text style={s.bubbleTime}>{ago(m.createdAt)}</Text></View>;
  };
  return <>
    {dm && <Pressable style={[s.listCard, s.msgRow, { paddingHorizontal: 14, borderBottomWidth: 0 }]} onPress={() => openProfile(dm.id)}><Photo uri={dm.photo} name={dm.name} size={44} /><View style={{ flex: 1, gap: 3 }}><View style={[s.row, { flexWrap: 'wrap', gap: 5 }]}><Text style={s.cardTitle}>{dm.name}</Text><Level level={dm.level} gender={dm.gender} /><IdBadge badge={dm.idBadge} userId={dm.id} small /></View><Text style={s.small} numberOfLines={1}>{dm.bio || 'Tap to view profile'}</Text></View><View style={[s.row, { gap: 12 }]}><Pressable accessibilityLabel="Jump to the newest message" hitSlop={8} onPress={() => scrollRef.current?.scrollToEnd({ animated: true })}><Ionicons name="arrow-down-circle-outline" size={22} color={c.brand} /></Pressable><Pressable accessibilityLabel="Share profile" hitSlop={8} onPress={() => openShare({ kind: 'user', user: dm })}><Ionicons name="share-social-outline" size={20} color={c.muted} /></Pressable></View></Pressable>}
    <View style={{ gap: 12, paddingVertical: 6 }}>{thread.map(m => {
      const mine = m.fromId === user?.id;
      if (m.kind === 'ludo-invite') return <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start' }}><LudoInviteCard ctx={ctx} m={m} mine={mine} /></View>;
      if (m.kind === 'room-invite') return <RoomInviteCard key={m.id} m={m} mine={mine} onEnter={() => openRoom(m)} />;
      if (m.kind === 'photo-update') return <PhotoUpdateCard key={m.id} m={m} mine={mine} liked={!!liked[m.fromId]} onLike={() => like(m.fromId)} onOpen={() => openProfile(m.fromId)} />;
      return <View key={m.id} style={[s.row, { alignItems: 'flex-end', alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '86%' }]}>{!mine && <Photo uri={dm?.photo} name={dm?.name} size={30} />}{bubble(m, mine)}</View>;
    })}</View>
    <View style={s.composer}>
      <Pressable accessibilityLabel="Send a gift" onPress={() => { if (!dm) return; setRecipient(dm.id); setGiftFromDm(true); navigate('gifts'); }} style={{ paddingRight: 6 }}><LinearGradient colors={['#FFB21C', '#FF2E74']} style={s.sendBtn}><MaterialCommunityIcons name="gift" size={16} color="white" /></LinearGradient></Pressable>
      <VoiceRecorder disabled={busy} onSend={sendVoice} />
      <Pressable accessibilityLabel="Emoji" onPress={() => setDmEmoji(!dmEmoji)} style={{ paddingRight: 6 }}><Ionicons name={dmEmoji ? 'close-circle-outline' : 'happy-outline'} size={23} color={c.muted} /></Pressable>
      <TextInput accessibilityLabel="Message" placeholder="Send a message..." placeholderTextColor={c.faint} value={text} onChangeText={setText} style={s.composerInput} onSubmitEditing={sendMessage} />
      <Pressable accessibilityLabel="Send message" disabled={!text.trim() || busy} onPress={sendMessage}><LinearGradient colors={brand} style={[s.sendBtn, !text.trim() && { opacity: .5 }]}><Ionicons name="send" size={16} color="white" /></LinearGradient></Pressable>
    </View>
    {dmEmoji && <View style={{ backgroundColor: c.bg, borderRadius: 18, padding: 6, marginTop: 8 }}><EmojiGrid size={38} columns={7} maxHeight={220} onPick={e => setText(text + e.char)} /></View>}
  </>;
}

export function renderComments(ctx: AppCtx) {
  const {
    act, api, busy, comments, page, post, refresh, setComments, setText, text
  } = ctx;
  if (!(page === 'comments' && post)) return null;
  return <><View style={s.post}><View style={s.row}><Photo uri={post.author?.photo} name={post.author?.name} /><View style={{ flex: 1 }}><Text style={s.cardTitle}>{post.author?.name}</Text><Text style={s.tiny}>{ago(post.createdAt)}</Text></View></View><Text style={[s.body, { marginTop: 12 }]}>{post.text}</Text></View><Heading title={`${comments.length} ${comments.length === 1 ? 'comment' : 'comments'}`} />{comments.map(cm => <View key={cm.id} style={[s.row, { alignItems: 'flex-start', marginBottom: 14 }]}><Photo uri={cm.author?.photo} name={cm.author?.name} size={38} /><View style={[s.bubble, { flex: 1 }]}><Text style={s.chatAuthorLight}>{cm.author?.name || 'Member'}</Text><Text style={s.body}>{cm.text}</Text><Text style={s.bubbleTime}>{ago(cm.createdAt)}</Text></View></View>)}<View style={s.composer}><TextInput accessibilityLabel="Your comment" placeholder="Write a comment..." placeholderTextColor={c.faint} value={text} onChangeText={setText} style={s.composerInput} /><Pressable accessibilityLabel="Post comment" disabled={busy || !text.trim()} onPress={() => act(async () => { await api(`/posts/${post.id}/comments`, 'POST', { text }); setComments(await api(`/posts/${post.id}/comments`)); setText(''); await refresh(); })}><LinearGradient colors={brand} style={[s.sendBtn, !text.trim() && { opacity: .5 }]}><Ionicons name="send" size={18} color="white" /></LinearGradient></Pressable></View></>;
}

export function renderNotifications(ctx: AppCtx) {
  const {
    notifs, openProfile, page
  } = ctx;
  if (!(page === 'notifications')) return null;
  return <View style={s.listCard}>{notifs.map((n, k) => <Pressable key={n.id} style={[s.msgRow, k === notifs.length - 1 && { borderBottomWidth: 0 }]} onPress={() => n.fromId && openProfile(n.fromId)}><View><Photo uri={n.from?.photo} name={n.from?.name} size={48} /><View style={[s.notifIcon, { backgroundColor: n.type === 'photo-like' ? c.brand : n.type === 'gift' ? c.mango : n.type === 'comment' ? c.blue : n.type === 'admin' ? c.teal : c.brand }]}><Ionicons name={n.type === 'photo-like' ? 'heart' : n.type === 'gift' ? 'gift' : n.type === 'comment' ? 'chatbubble' : n.type === 'admin' ? 'shield-checkmark' : 'person-add'} size={11} color="white" /></View></View><View style={{ flex: 1, gap: 3 }}><Text style={[s.body, !n.read && { fontWeight: '800' }]}>{n.text}</Text><Text style={s.tiny}>{ago(n.at)}</Text></View></Pressable>)}{!notifs.length && <Empty title="No notifications yet" note="New followers, gifts and comments will show up here." />}</View>;
}

export function renderVisitors(ctx: AppCtx) {
  const {
    following, openProfile, page, toggleFollow, visitors
  } = ctx;
  if (!(page === 'visitors')) return null;
  return <>{visitors.length ? <View style={s.listCard}>{visitors.map((v, k) => { const isF = following.includes(v.user.id); return <Pressable key={v.user.id} style={[s.msgRow, k === visitors.length - 1 && { borderBottomWidth: 0 }]} onPress={() => openProfile(v.user.id)}><Photo uri={v.user.photo} name={v.user.name} size={50} /><View style={{ flex: 1, gap: 3 }}><View style={[s.row, { flexWrap: 'wrap' }]}><Text style={s.cardTitle}>{v.user.name}</Text><Level level={v.user.level} gender={v.user.gender} /></View><Text style={s.tiny}>{v.kind === 'photo' ? 'Viewed your photo' : 'Visited your profile'} {ago(v.at)}</Text></View><Pressable onPress={() => toggleFollow(v.user.id)} style={[s.followBtn, isF && s.followingBtn]}><Text style={[s.followText, isF && { color: c.muted }]}>{isF ? 'Following' : 'Follow back'}</Text></Pressable></Pressable>; })}</View> : <Empty title="No visitors yet" note="Join a room and chat with people. Visitors to your profile will show up here." />}</>;
}

export function renderStrangers(ctx: AppCtx) {
  const {
    openDm, page, strangerConvs
  } = ctx;
  if (!(page === 'strangers')) return null;
  return <><Text style={s.bodyMuted}>Messages from people you don’t follow land here.</Text><View style={s.listCard}>{strangerConvs.map((cv, k) => <Pressable key={cv.user.id} style={[s.msgRow, k === strangerConvs.length - 1 && { borderBottomWidth: 0 }]} onPress={() => openDm(cv.user)}><Photo uri={cv.user.photo} name={cv.user.name} size={50} /><View style={{ flex: 1, gap: 3 }}><View style={[s.row, { justifyContent: 'space-between' }]}><Text style={[s.cardTitle, { flex: 1 }]}>{cv.user.name}</Text><Text style={s.tiny}>{ago(cv.lastMessage?.createdAt)}</Text></View><Text style={s.small}>{cv.lastMessage?.text}</Text></View></Pressable>)}</View>{!strangerConvs.length && <Empty title="No messages from strangers" note="" />}</>;
}
