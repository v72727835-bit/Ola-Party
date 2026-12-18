import React from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import AuthScreen from '../../AuthScreen';
import { brand, c } from '../theme';
import { s } from '../styles';
import { PageFade, Photo, Tabs } from '../components/ui';
import type { AppCtx } from '../state/context';
import { NAV_TABS, pageTitles } from './routes';
import { renderLudoConfirm } from '../screens/LudoEntry';
import GiftEffects from '../gifts/GiftEffects';
import { renderLudoOverlay } from '../screens/LudoTable';
import ShareSheet, { openShare } from '../live/ShareSheet';
import DeepLinks from '../live/DeepLinks';
import { setContactsTab } from '../live/LivePages';

type Screens = { homeScreen: React.ReactNode; exploreScreen: React.ReactNode; messagesScreen: React.ReactNode; meScreen: React.ReactNode; roomScreen: React.ReactNode; detail: React.ReactNode };

/** App frame: sign-in gate, app bar with Back, status bars, tab headers, the scroll area and the bottom tab bar. */
export function renderAppShell(ctx: AppCtx, { homeScreen, exploreScreen, messagesScreen, meScreen, roomScreen, detail }: Screens) {
  const {
    act, api, back, busy, connected, dm, error, exploreTab, game, homeTab, insets, leaveRoom, loadCatalog, loading,
    navigate, notice, notifUnread, openWallet, page, q, refresh, room, rooms, saveSession, scrollRef,
    setDescription, setError, setExploreTab, setHomeTab, setNotifUnread, setNotifs, setQ, setRetry, setTab,
    setText, setTitle, tab, token, unread, width
  } = ctx;
  const authScreen = <AuthScreen api={(path, method, body) => api(path, method, body, '')} onSession={saveSession} initialInfo={notice} />;
  const titles = pageTitles(dm, game);
  const navTabs = NAV_TABS;
  const statusBars = <>{!connected && <Pressable accessibilityRole="button" onPress={() => { setRetry(x => x + 1); refresh(); }} style={s.connection}><Ionicons name="cloud-offline" size={18} color="#9A5B00" /><Text style={s.connectionText}>Connecting to server... tap to retry</Text></Pressable>}
    {!!error && <View style={s.errorBar}><Ionicons name="alert-circle" size={20} color={c.red} /><Text accessibilityRole="alert" style={[s.error, { flex: 1 }]}>{error}</Text><Pressable accessibilityLabel="Dismiss error" onPress={() => setError('')}><Ionicons name="close" size={22} color={c.red} /></Pressable></View>}
    {!!notice && <View accessibilityLiveRegion="polite" style={s.notice}><Ionicons name="checkmark-circle" color={c.teal} size={20} /><Text style={s.noticeText}>{notice}</Text></View>}
    {busy && <View style={s.progress}><ActivityIndicator size="small" color={c.brand} /></View>}</>;

  const mainHeader = tab === 'Party' ? <View style={[s.header, { paddingTop: insets.top + 10 }]}><View style={[s.row, { justifyContent: 'space-between' }]}><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1, marginRight: 8 }}><Tabs big gap={12} items={['Follow', 'Live', 'Party', 'Game']} value={homeTab} onChange={setHomeTab} /></ScrollView><View style={[s.row, { gap: 12 }]}><Pressable accessibilityLabel="Rankings" onPress={() => loadCatalog('leaderboard')}><LinearGradient colors={['#FFC23C', '#FF7A1A']} style={s.headerBadge}><MaterialCommunityIcons name="crown" size={16} color="white" /></LinearGradient></Pressable><Pressable accessibilityLabel="Share Party App" onPress={() => openShare({ kind: 'app' })}><Ionicons name="share-social-outline" size={21} color={c.ink} /></Pressable><Pressable accessibilityLabel="Wallet" onPress={openWallet}><Ionicons name="wallet-outline" size={22} color={c.ink} /></Pressable><Pressable accessibilityLabel="Refresh" onPress={refresh}><Ionicons name="refresh" size={21} color={c.ink} /></Pressable></View></View><View style={s.search}><Ionicons name="search" color={c.faint} size={19} /><TextInput accessibilityLabel="Search rooms" placeholder="Search rooms or room ID" placeholderTextColor={c.faint} value={q} onChangeText={setQ} style={s.searchInput} /></View></View>
    : tab === 'Explore' ? <View style={[s.header, { paddingTop: insets.top + 10 }]}><View style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.bigTitle}>Explore</Text><View style={[s.row, { gap: 16 }]}><Pressable accessibilityLabel="Share Party App" onPress={() => openShare({ kind: 'app' })}><Ionicons name="share-social-outline" size={21} color={c.ink} /></Pressable><Pressable accessibilityLabel="Refresh" onPress={refresh}><Ionicons name="refresh" size={21} color={c.ink} /></Pressable></View></View><Tabs items={['Moments', 'People']} value={exploreTab} onChange={setExploreTab} /></View>
    : tab === 'Messages' ? <View style={[s.header, { paddingTop: insets.top + 10, paddingBottom: 12 }]}><View style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.bigTitle}>Messages</Text><View style={[s.row, { gap: 16 }]}><Pressable accessibilityLabel="Contacts" onPress={() => { setContactsTab('Friends'); navigate('contacts'); }}><Ionicons name="people-outline" size={22} color={c.ink} /></Pressable><Pressable accessibilityLabel="Invite friends" onPress={() => openShare({ kind: 'app' })}><Ionicons name="person-add-outline" size={21} color={c.ink} /></Pressable><Pressable accessibilityLabel="Notifications" onPress={() => act(async () => { setNotifs(await api('/me/notifications')); navigate('notifications'); if (notifUnread) { api('/me/notifications/read', 'POST', {}).catch(() => {}); setNotifUnread(0); } })}><Ionicons name="notifications-outline" size={22} color={c.ink} />{notifUnread > 0 && <View style={s.navBadge}><Text style={s.navBadgeText}>{notifUnread}</Text></View>}</Pressable><Pressable accessibilityLabel="Refresh" onPress={refresh}><Ionicons name="refresh" size={21} color={c.ink} /></Pressable></View></View></View> : null;

  const inRoom = !!(token && page === 'room' && room);
  // The Ludo table is a dark purple room like the games lounge.
  const ludoPage = page === 'game' && ctx.game?.type === 'ludo'; const wallPage = page === 'gift-wall' || page === 'entry-gifts'; const darkBg = ludoPage ? '#2B1A5C' : wallPage ? '#24150B' : '#15111f';
  return <View style={s.outer}><StatusBar style={inRoom || ludoPage || wallPage || (token && !page && tab === 'Me') ? 'light' : 'dark'} /><View style={[s.shell, (page === 'games' || ludoPage || wallPage) && { backgroundColor: ludoPage ? '#2B1A5C' : wallPage ? '#24150B' : '#100e17' }, inRoom && { backgroundColor: '#0E0726' }]}>{!token ? authScreen : inRoom ? roomScreen : <>
    {wallPage ? null : page ? <View style={[s.appBar, { paddingTop: insets.top + 6 }, (page === 'games' || ludoPage || wallPage) && { backgroundColor: darkBg, borderColor: '#ffffff12' }]}><Pressable accessibilityLabel="Go back" onPress={back} style={s.back}><Ionicons name="chevron-back" size={26} color={page === 'games' || ludoPage || wallPage ? '#eee8f5' : c.ink} /></Pressable><Text style={[s.barTitle, (page === 'games' || ludoPage || wallPage) && { color: '#eee8f5' }]} numberOfLines={1}>{titles[page]}</Text><View style={{ width: 42 }} /></View> : mainHeader}
    {statusBars}
    {wallPage ? <PageFade key={page} fill>{detail}</PageFade> : <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={[!page && tab === 'Me' ? { paddingBottom: 30 } : s.content, !!page && { paddingBottom: insets.bottom + 30 }]} keyboardShouldPersistTaps="handled">{loading && !page && tab === 'Party' && !rooms.length && <ActivityIndicator style={{ marginVertical: 25 }} color={c.brand} />}<PageFade key={page || tab}>{page ? detail : tab === 'Party' ? homeScreen : tab === 'Explore' ? exploreScreen : tab === 'Messages' ? messagesScreen : meScreen}</PageFade></ScrollView>}
    {renderLudoOverlay(ctx)}
    {room && <Pressable accessibilityLabel="Back to room" onPress={() => navigate('room')} style={[s.floatRoom, { bottom: page ? insets.bottom + 20 : Math.max(insets.bottom, 8) + 78 }]}><Photo uri={room.cover} name={room.title} size={50} radius={14} /><View style={s.floatEq}><MaterialCommunityIcons name="equalizer" size={14} color="white" /></View><Pressable accessibilityLabel="Leave room" onPress={leaveRoom} style={s.floatClose}><Ionicons name="close" size={14} color="white" /></Pressable></Pressable>}
    {!page && <View style={[s.bottomNav, { paddingBottom: Math.max(insets.bottom, 8) }]}>{navTabs.map(t => { if (t.name === '+') return <Pressable key="+" accessibilityLabel="Start a room" style={s.navItem} onPress={() => { setTitle(''); setDescription(''); navigate('create-room'); }}><LinearGradient colors={brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.navPlus}><Ionicons name="add" size={26} color="white" /></LinearGradient></Pressable>; const on = tab === t.name; return <Pressable accessibilityRole="tab" accessibilityLabel={t.name} accessibilityState={{ selected: on }} key={t.name} style={s.navItem} onPress={() => { setTab(t.name); setText(''); }}><View><Ionicons name={on ? t.active : t.icon} size={22} color={on ? c.brand : '#4B4763'} />{t.name === 'Messages' && unread > 0 && <View style={s.navBadge}><Text style={s.navBadgeText}>{unread}</Text></View>}</View><Text style={[s.navLabel, on && { color: c.brand, fontWeight: '800' }]}>{t.name}</Text></Pressable>; })}</View>}
  </>}{renderLudoConfirm(ctx)}{!!token && <GiftEffects who={ctx.who} selfId={ctx.user?.id} />}{!!token && <ShareSheet api={api} selfId={ctx.user?.id} />}{!!token && <DeepLinks ctx={ctx} />}</View>{Platform.OS === 'web' && width > 1060 && <View style={s.desktopNote}><Text style={s.desktopLogo}>Party App</Text><Text style={s.desktopText}>Live voice rooms.{'\n'}Real people.</Text></View>}</View>;
}
