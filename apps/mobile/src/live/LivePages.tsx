// Pages for the "Live Party" features: contacts (friends, following, followers, channels), the VIP ID shop,
// people who liked my photo, and messages from the Party App team.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { s } from '../styles';
import { Coin, Empty, Level, Photo, Tabs } from '../components/ui';
import { ago } from '../utils';
import { brand, c } from '../theme';
import { Item } from '../types';
import type { AppCtx } from '../state/context';
import { IdBadge } from './LiveParts';

/** Who the contacts page shows first: set before navigating to 'contacts'. */
export let contactsTab = 'Friends';
export const setContactsTab = (t: string) => { contactsTab = t; };

function Person({ ctx, p, last, right }: { ctx: AppCtx; p: Item; last: boolean; right?: React.ReactNode }) {
  return <Pressable style={[s.msgRow, last && { borderBottomWidth: 0 }]} onPress={() => ctx.openProfile(p.id)}>
    <Photo uri={p.photo} name={p.name} size={44} />
    <View style={{ flex: 1, gap: 3 }}><View style={[s.row, { flexWrap: 'wrap', gap: 5 }]}><Text style={s.cardTitle} numberOfLines={1}>{p.name}</Text><Level level={p.level} gender={p.gender} /><IdBadge badge={p.idBadge} small /></View>{!!p.bio && <Text style={s.tiny} numberOfLines={1}>{p.bio}</Text>}</View>
    {right}
  </Pressable>;
}

/** Point 28: Friends / Following / Followers / Channel, like the reference app's contacts page. */
function Contacts({ ctx }: { ctx: AppCtx }) {
  const { api, user, following, toggleFollow, enterRoom } = ctx;
  const [tab, setTab] = useState(contactsTab); const [list, setList] = useState<Item[] | null>(null); const [err, setErr] = useState('');
  useEffect(() => {
    setList(null); setErr(''); contactsTab = tab;
    const path = tab === 'Channel' ? '/me/channels' : `/users/${user?.id}/relations?type=${tab.toLowerCase()}`;
    api(path).then(setList).catch((e: any) => { setList([]); setErr(e.message); });
  }, [tab, following.length]);
  const counts: Record<string, number> = { Friends: following.filter(id => user?.followers?.includes(id)).length, Following: following.length, Followers: user?.followers?.length ?? 0 };
  return <>
    <Tabs items={['Friends', 'Following', 'Followers', 'Channel']} value={tab} onChange={setTab} />
    {tab !== 'Channel' && <Text style={[s.tiny, { marginTop: 10 }]}>You have {counts[tab]} {tab.toLowerCase()}</Text>}
    {!!err && <Text style={[s.small, { color: c.red }]}>{err}</Text>}
    {list === null ? <ActivityIndicator style={{ marginVertical: 30 }} color={c.brand} /> : tab === 'Channel'
      ? <View style={[s.listCard, { marginTop: 10 }]}>{list.map((r, k) => <Pressable key={r.id} style={[s.msgRow, k === list.length - 1 && { borderBottomWidth: 0 }]} onPress={() => enterRoom(r)}><Photo uri={r.cover} name={r.title} size={44} radius={10} /><View style={{ flex: 1 }}><Text style={s.cardTitle} numberOfLines={1}>{r.title}</Text><Text style={s.tiny}>ID {r.code} · {r.members?.length || 0} inside</Text></View><Text style={s.link}>Enter</Text></Pressable>)}{!list.length && <Empty title="No channels yet" note="Rooms you and the people you follow create show up here." />}</View>
      : <View style={[s.listCard, { marginTop: 10 }]}>{list.map((p, k) => { const isF = following.includes(p.id); return <Person key={p.id} ctx={ctx} p={p} last={k === list.length - 1} right={<Pressable onPress={() => toggleFollow(p.id)} style={[s.followBtn, isF && s.followingBtn]}><Text style={[s.followText, isF && { color: c.muted }]}>{tab === 'Friends' ? 'Friends' : isF ? 'Following' : 'Follow back'}</Text></Pressable>} />; })}{!list.length && <Empty title={`No ${tab.toLowerCase()} yet`} note={tab === 'Friends' ? 'When you and someone follow each other, you become friends.' : 'Meet people in rooms and follow them.'} />}</View>}
  </>;
}

/** Point 26: 10 coloured VIP IDs plus Silver and Gold. Prices come from the admin console. */
function IdShop({ ctx }: { ctx: AppCtx }) {
  const { api, user, refresh, setNotice } = ctx;
  const [list, setList] = useState<Item[] | null>(null); const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  const load = () => api('/id-badges').then(setList).catch((e: any) => { setList([]); setErr(e.message); });
  useEffect(() => { load(); }, []);
  const act = async (b: Item, path: string, body: Item = {}) => { setBusy(b.id); setErr(''); try { await api(path, 'POST', body); await load(); await refresh(); setNotice(body.on === false ? 'ID removed from your profile.' : `${b.label} ID is on your profile.`); } catch (e: any) { setErr(e.message); } finally { setBusy(''); } };
  return <>
    <Text style={s.bodyMuted}>A coloured VIP ID shows next to your level on your profile and in every message you send.</Text>
    {!!err && <Text style={[s.small, { color: c.red }]}>{err}</Text>}
    <View style={[s.row, { justifyContent: 'space-between', marginVertical: 6 }]}><Text style={s.small}>Your coins</Text><Coin n={user?.coins ?? 0} /></View>
    {list === null ? <ActivityIndicator style={{ marginVertical: 30 }} color={c.brand} /> : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {list.map(b => <View key={b.id} style={{ width: '48%', backgroundColor: 'white', borderRadius: 16, padding: 12, gap: 8, borderWidth: b.equipped ? 2 : 1, borderColor: b.equipped ? c.brand : c.line }}>
        <LinearGradient colors={b.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: 54, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}><IdBadge badge={b} userId={user?.id} /></LinearGradient>
        <Text style={s.menuText}>{b.label}</Text>
        <Text style={s.tiny}>{b.owned ? (b.expiresAt ? `Yours until ${new Date(b.expiresAt).toLocaleDateString()}` : 'Yours forever') : b.days ? `${b.days} days` : 'Forever'}</Text>
        {b.owned
          ? <Pressable disabled={!!busy} onPress={() => act(b, `/id-badges/${b.id}/equip`, { on: !b.equipped })} style={{ borderRadius: 14, paddingVertical: 7, alignItems: 'center', backgroundColor: b.equipped ? '#F1EEF8' : c.brand }}>{busy === b.id ? <ActivityIndicator size="small" color={c.brand} /> : <Text style={{ fontWeight: '800', color: b.equipped ? c.muted : 'white' }}>{b.equipped ? 'Remove' : 'Use'}</Text>}</Pressable>
          : <Pressable disabled={!!busy} onPress={() => act(b, `/id-badges/${b.id}/buy`)}><LinearGradient colors={brand} style={{ borderRadius: 14, paddingVertical: 7, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6 }}>{busy === b.id ? <ActivityIndicator size="small" color="white" /> : <><Text style={{ color: 'white', fontWeight: '800' }}>Buy</Text><Coin n={b.price} size={13} dark /></>}</LinearGradient></Pressable>}
      </View>)}
    </View>}
  </>;
}

/** Point 22: people who liked my profile photo. */
function PhotoLikes({ ctx }: { ctx: AppCtx }) {
  const [list, setList] = useState<Item[] | null>(null);
  useEffect(() => { ctx.api('/me/photo-likes').then(setList).catch(() => setList([])); }, []);
  if (list === null) return <ActivityIndicator style={{ marginVertical: 30 }} color={c.brand} />;
  return list.length ? <View style={s.listCard}>{list.map((v, k) => <Person key={v.user.id} ctx={ctx} p={v.user} last={k === list.length - 1} right={<View style={{ alignItems: 'flex-end', gap: 2 }}><Ionicons name="heart" size={18} color={c.brand} /><Text style={s.tiny}>{ago(v.at)}</Text></View>} />)}</View>
    : <Empty title="No likes yet" note="When someone taps the heart on your profile photo, they show up here." />;
}

/** Point 37: messages the Party App team sent to everyone. */
function TeamInbox({ ctx }: { ctx: AppCtx }) {
  const [data, setData] = useState<Item | null>(null);
  useEffect(() => { ctx.api('/me/broadcasts').then(d => { setData(d); if (d.unread) ctx.api('/me/broadcasts/read', 'POST', {}).catch(() => {}); }).catch(() => setData({ items: [] })); }, []);
  if (!data) return <ActivityIndicator style={{ marginVertical: 30 }} color={c.brand} />;
  return <>{data.items.map((b: Item) => <View key={b.id} style={[s.card, { gap: 6, marginBottom: 10 }]}><View style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.cardTitle}>{b.title}</Text><Text style={s.tiny}>{ago(b.at)}</Text></View><Text style={s.body}>{b.text}</Text></View>)}{!data.items.length && <Empty title="No messages yet" note="News and announcements from the Party App team show up here." />}</>;
}

export function renderLivePages(ctx: AppCtx) {
  const { page } = ctx;
  if (page === 'contacts') return <Contacts ctx={ctx} />;
  if (page === 'id-shop') return <IdShop ctx={ctx} />;
  if (page === 'photo-likes') return <PhotoLikes ctx={ctx} />;
  if (page === 'team-inbox') return <TeamInbox ctx={ctx} />;
  return null;
}
