// Inbox rows on the Messages tab: messages from the Party App team (with count and unread badge, point 37)
// and people who liked my profile photo (point 22).
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { s } from '../styles';
import { brand, c } from '../theme';
import { ago } from '../utils';
import { Item } from '../types';
import type { AppCtx } from '../state/context';

export function TeamRow({ ctx }: { ctx: AppCtx }) {
  const [d, setD] = useState<Item>({ items: [], total: 0, unread: 0 });
  useEffect(() => { ctx.api('/me/broadcasts').then(setD).catch(() => {}); }, [ctx.notifUnread, ctx.conversations.length]);
  const last = d.items[0];
  return <Pressable style={s.msgRow} onPress={() => { setD((x: Item) => ({ ...x, unread: 0 })); ctx.navigate('team-inbox'); }}>
    <LinearGradient colors={brand} style={s.sysIcon}><Ionicons name="megaphone" size={19} color="white" /></LinearGradient>
    <View style={{ flex: 1, gap: 3 }}>
      <View style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.cardTitle}>Party App Team{d.total ? ` (${d.total})` : ''}</Text><Text style={s.tiny}>{last ? ago(last.at) : 'Today'}</Text></View>
      <View style={s.row}><Text style={[s.small, { flex: 1 }]} numberOfLines={1}>{last ? last.text : 'Welcome! Tap any room on Party to join the conversation.'}</Text>{d.unread > 0 && <View style={s.badge}><Text style={s.badgeText}>{d.unread}</Text></View>}</View>
    </View>
  </Pressable>;
}

export function LikesRow({ ctx }: { ctx: AppCtx }) {
  const [list, setList] = useState<Item[]>([]);
  useEffect(() => { ctx.api('/me/photo-likes').then(setList).catch(() => {}); }, [ctx.notifUnread]);
  return <Pressable style={s.msgRow} onPress={() => ctx.navigate('photo-likes')}>
    <LinearGradient colors={['#FF5A8A', '#FF2E74']} style={s.sysIcon}><Ionicons name="heart" size={19} color="white" /></LinearGradient>
    <View style={{ flex: 1, gap: 3 }}><Text style={s.cardTitle}>People who liked my photo</Text><Text style={s.small} numberOfLines={1}>{list[0] ? `${list[0].user.name}${list.length > 1 ? ` and ${list.length - 1} more` : ''} liked your profile photo` : 'Likes on your profile photo show up here'}</Text></View>
    {list.length > 0 ? <View style={s.badge}><Text style={s.badgeText}>{list.length}</Text></View> : <Ionicons name="chevron-forward" size={16} color={c.faint} />}
  </Pressable>;
}
