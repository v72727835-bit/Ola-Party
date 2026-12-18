import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { s } from '../styles';
import { Empty, Photo } from '../components/ui';
import { ago, firstName } from '../utils';
import { brand, c } from '../theme';
import type { AppCtx } from '../state/context';
import { TeamRow, LikesRow } from '../live/InboxRows';
import { IdBadge } from '../live/LiveParts';
import { setContactsTab } from '../live/LivePages';

export function renderMessages(ctx: AppCtx) {
  const {
    act, allPeople, api, conversations, enterRoom, knownConvs, navigate, openDm, rooms, setVisitors, strangerConvs,
    user
  } = ctx;
  const onlineFriends = Object.values(allPeople).filter(p => p.id !== user?.id);
  return <>
    <Pressable onPress={() => { setContactsTab('Friends'); navigate('contacts'); }} style={[s.card, s.row, { gap: 10, marginBottom: 14, paddingVertical: 12 }]}><Ionicons name="people-circle" size={30} color={c.brand} /><View style={{ flex: 1 }}><Text style={s.menuText}>Friends, following and followers</Text><Text style={s.tiny}>See everyone you are connected with</Text></View><View style={{ backgroundColor: '#FFD43B', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5 }}><Text style={{ fontWeight: '800', color: '#3A2A00', fontSize: 12 }}>Open</Text></View></Pressable>
    {onlineFriends.length > 0 && <><Text style={[s.label, { marginBottom: 12 }]}>Chatting friends online</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingBottom: 16 }}>{onlineFriends.slice(0, 12).map(p => <Pressable key={p.id} style={{ alignItems: 'center', gap: 4, width: 66 }} onPress={() => { const r = rooms.find(rr => rr.members?.includes(p.id)); if (r) enterRoom(r); }}><View><Photo uri={p.photo} name={p.name} size={50} /><View style={s.onlineDot} /></View><Text style={s.faceLabel}>{firstName(p.name)}</Text><Text style={s.tiny}>In a room</Text></Pressable>)}</ScrollView></>}
    <View style={s.listCard}>
      <TeamRow ctx={ctx} />
      <Pressable style={s.msgRow} onPress={() => act(async () => { setVisitors(await api('/me/visitors')); navigate('visitors'); })}><LinearGradient colors={['#8B3DFF', '#3D7BFF']} style={s.sysIcon}><Ionicons name="eye" size={19} color="white" /></LinearGradient><View style={{ flex: 1, gap: 3 }}><Text style={s.cardTitle}>People who visited me</Text><Text style={s.small}>Who viewed your profile or photo</Text></View><Ionicons name="chevron-forward" size={16} color={c.faint} /></Pressable>
      <LikesRow ctx={ctx} />
      {strangerConvs.length > 0 && <Pressable style={s.msgRow} onPress={() => navigate('strangers')}><View style={{ width: 46, height: 46 }}>{strangerConvs.slice(0, 2).map((cv, i) => <View key={cv.user.id} style={{ position: 'absolute', left: i * 12, top: i * 12 }}><Photo uri={cv.user.photo} name={cv.user.name} size={32} /></View>)}</View><View style={{ flex: 1, gap: 3 }}><View style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.cardTitle}>Unknown friend messages</Text><Text style={s.tiny}>{ago(strangerConvs[0]?.lastMessage?.createdAt)}</Text></View><View style={s.row}><Text style={[s.small, { flex: 1 }]}>{strangerConvs[0]?.user?.name}: {strangerConvs[0]?.lastMessage?.text}</Text><View style={s.badge}><Text style={s.badgeText}>{strangerConvs.length}</Text></View></View></View></Pressable>}
      {knownConvs.map((cv, k) => { const mine = cv.lastMessage?.fromId === user?.id; return <Pressable key={cv.user.id} style={[s.msgRow, k === knownConvs.length - 1 && { borderBottomWidth: 0 }]} onPress={() => openDm(cv.user)}><Photo uri={cv.user.photo} name={cv.user.name} size={46} /><View style={{ flex: 1, gap: 3 }}><View style={[s.row, { justifyContent: 'space-between' }]}><View style={[s.row, { flex: 1, gap: 5 }]}><Text style={[s.cardTitle, { flexShrink: 1 }]} numberOfLines={1}>{cv.user.name}</Text><IdBadge badge={cv.user.idBadge} small /></View><Text style={s.tiny}>{ago(cv.lastMessage?.createdAt)}</Text></View><View style={s.row}><Text style={[s.small, { flex: 1 }]}>{mine ? 'You: ' : ''}{cv.lastMessage?.kind === 'voice' ? '🎤 Voice message' : cv.lastMessage?.kind === 'room-invite' ? `Room invitation: ${cv.lastMessage.roomTitle}` : cv.lastMessage?.kind === 'photo-update' ? '📷 Updated profile photo' : cv.lastMessage?.text || 'Say hello'}</Text>{!mine && <View style={s.badge}><Text style={s.badgeText}>1</Text></View>}</View></View></Pressable>; })}
    </View>
    {!conversations.length && <Empty title="Your inbox is empty" note="Open someone’s profile to send them a message." />}
  </>;
}
