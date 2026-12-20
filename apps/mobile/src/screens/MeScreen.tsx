import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, Text, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { s } from '../styles';
import { Button, Coin, Diamond, Empty, Level, Photo, Tabs } from '../components/ui';
import { ago, shortId } from '../utils';
import { c } from '../theme';
import type { AppCtx } from '../state/context';
import { PostMedia } from '../components/PostMedia';
import { ProfileHero } from '../live/ProfileHero';
import { IdBadge } from '../live/LiveParts';
import { setContactsTab } from '../live/LivePages';

export function renderMe(ctx: AppCtx) {
  const {
    aboutRows, following, honorGrid, insets, loadCatalog, meTab, navigate, setWallUser, openEdit, openWallet, posts, setMeTab,
    user, supportUnread, openSupport
  } = ctx;
  const friends = following.filter(id => user?.followers?.includes(id)).length;
  const myPosts = posts.filter(p => p.author?.id === user?.id);
  return <>
    <LinearGradient colors={['#FF2E74', '#8B3DFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.meHead, { paddingTop: insets.top + 14 }]}>
      <View style={s.meGlow} />
      <View style={[s.row, { justifyContent: 'flex-end', gap: 12 }]}><Pressable accessibilityLabel="Edit profile" style={s.glassBtn} onPress={() => { openEdit(); }}><Ionicons name="create-outline" size={18} color="white" /></Pressable><Pressable accessibilityLabel="Settings" style={s.glassBtn} onPress={() => navigate('settings')}><Ionicons name="settings-outline" size={18} color="white" /></Pressable></View>
      {user && <ProfileHero ctx={ctx} p={user} self />}{user?.vip && <View style={[s.vipTag, { alignSelf: 'center', marginTop: 6 }]}><MaterialCommunityIcons name="crown" size={12} color="#7A4A00" /><Text style={s.vipTagText}>VIP</Text></View>}
    </LinearGradient>
    <View style={s.meBody}>
      <View style={s.statsRow}>{([['Followers', user?.followers?.length ?? 0], ['Following', following.length], ['Friends', friends]] as [string, number][]).map(([l, n]) => <Pressable accessibilityRole="button" accessibilityLabel={`${n} ${l}`} key={l} style={s.stat} onPress={() => { setContactsTab(l); navigate('contacts'); }}><Text style={s.statNum}>{n}</Text><Text style={s.statLabel}>{l}</Text></Pressable>)}</View>
      <View style={[s.row, { gap: 10 }]}><Pressable style={{ flex: 1 }} onPress={() => loadCatalog('families')}><LinearGradient colors={['#FFE1EC', '#FFF4F8']} style={s.miniCard}><Text style={s.miniTitle}>Family</Text><Text style={s.small}>Join a crew</Text></LinearGradient></Pressable><Pressable style={{ flex: 1 }} onPress={() => loadCatalog('leaderboard')}><LinearGradient colors={['#FFF0CC', '#FFF9EB']} style={s.miniCard}><Text style={s.miniTitle}>Rankings</Text><Text style={s.small}>This week</Text></LinearGradient></Pressable></View>
      <Pressable onPress={openWallet} style={s.walletCard}><View style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.cardTitle}>Wallet</Text><View style={s.row}><Coin n={user?.coins ?? 0} /><Diamond n={user?.diamonds ?? 0} /><Ionicons name="chevron-forward" size={18} color={c.faint} /></View></View>
        <View style={[s.row, { gap: 10, marginTop: 12 }]}><Pressable style={s.walletTile} onPress={() => loadCatalog('vip')}><MaterialCommunityIcons name="crown" size={22} color={c.gold} /><View><Text style={s.menuText}>VIP</Text><Text style={s.tiny}>{user?.vip ? 'Active' : 'Not active'}</Text></View></Pressable><Pressable style={s.walletTile} onPress={() => loadCatalog('decorations')}><MaterialCommunityIcons name="shield-crown" size={22} color={c.violet} /><View><Text style={s.menuText}>Style shop</Text><Text style={s.tiny}>Frames, badges</Text></View></Pressable></View>
        <Pressable accessibilityRole="button" accessibilityLabel="VIP ID" style={[s.walletTile, { marginTop: 10 }]} onPress={e => { e.stopPropagation?.(); navigate('id-shop'); }}><MaterialCommunityIcons name="card-account-details-star" size={22} color={c.brand} /><View style={{ flex: 1 }}><Text style={s.menuText}>VIP ID</Text><Text style={s.tiny}>Coloured ID next to your level</Text></View>{user?.idBadge ? <IdBadge badge={user.idBadge} small /> : <Ionicons name="chevron-forward" size={16} color={c.faint} />}</Pressable>
        <View style={[s.row, { gap: 8, marginTop: 10 }]}><Pressable accessibilityRole="button" accessibilityLabel="Gift Wall" style={[s.walletTile, { flexDirection: 'column', gap: 4, paddingHorizontal: 6 }]} onPress={e => { e.stopPropagation?.(); setWallUser(''); navigate('gift-wall'); }}><MaterialCommunityIcons name="gift" size={22} color={c.gold} /><Text style={[s.menuText, { fontSize: 14 }]} numberOfLines={1}>Gift Wall</Text><Text style={s.tiny} numberOfLines={1}>Gifts lit up</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Entry Gift" style={[s.walletTile, { flexDirection: 'column', gap: 4, paddingHorizontal: 6 }]} onPress={e => { e.stopPropagation?.(); navigate('entry-gifts'); }}><MaterialCommunityIcons name="door-open" size={22} color={c.brand} /><Text style={[s.menuText, { fontSize: 14 }]} numberOfLines={1}>Entry Gift</Text><Text style={s.tiny} numberOfLines={1}>3D room entry</Text></Pressable></View>
      </Pressable>
      {/* Points 43 and 45: help and legal pages from the profile menu. */}
      <View style={{ marginTop: 14, backgroundColor: 'white', borderRadius: 18, borderWidth: 1, borderColor: '#F0ECF8', overflow: 'hidden' }}>
        {([['support', 'headset', c.brand, 'Chat with Customer Care', supportUnread > 0 ? `${supportUnread} new ${supportUnread === 1 ? 'reply' : 'replies'}` : 'Questions about coins, rooms or your account'], ['terms', 'file-document-outline', '#3D7BFF', 'Terms & Conditions', 'Rules for using Party App'], ['privacy', 'shield-lock-outline', '#00B89C', 'Privacy Policy', 'How we use and protect your data']] as const).map(([key, icon, tint, title, sub], i) =>
          <Pressable key={key} accessibilityRole="button" accessibilityLabel={title} onPress={() => key === 'support' ? openSupport() : navigate(key)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13, borderTopWidth: i ? 1 : 0, borderTopColor: '#F3F0F9' }, pressed && { backgroundColor: '#FAF8FF' }]}>
            <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: tint + '1A', alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={icon} size={20} color={tint} /></View>
            <View style={{ flex: 1, gap: 2 }}><Text style={s.menuText}>{title}</Text><Text style={[s.tiny, key === 'support' && supportUnread > 0 && { color: c.brand, fontWeight: '800' }]} numberOfLines={1}>{sub}</Text></View>
            {key === 'support' && supportUnread > 0 && <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: c.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><Text style={s.navBadgeText}>{supportUnread}</Text></View>}
            <Ionicons name="chevron-forward" size={16} color={c.faint} />
          </Pressable>)}
      </View>
      <View style={{ marginTop: 18, marginBottom: 6 }}><Tabs items={['About me', 'Honor', 'Posts']} value={meTab} onChange={setMeTab} /></View>
      {meTab === 'About me' ? <View style={{ gap: 14, paddingVertical: 8 }}><Text style={s.body}>{user?.bio || 'Introduce yourself in a few words.'}</Text>{aboutRows(user)}<Button title="Edit details" soft onPress={openEdit} /><Button title="Daily rewards" soft onPress={() => loadCatalog('tasks')} /></View>
        : meTab === 'Honor' ? honorGrid
        : <>{myPosts.map(p => <View key={p.id} style={s.post}><Text style={s.tiny}>{ago(p.createdAt)}</Text>{!!p.text && <Text style={[s.body, { marginTop: 6 }]}>{p.text}</Text>}<View style={{ marginTop: 8 }}><PostMedia media={p.media || []} /></View><Text style={s.tiny}>♥ {p.likes?.length || 0}</Text></View>)}{!myPosts.length && <Empty title="No posts yet" note="Share your first moment from Explore → Moments." />}</>}
    </View>
  </>;
}
