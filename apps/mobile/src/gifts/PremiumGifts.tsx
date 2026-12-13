// Premium Gift and Entry Gift pages (opened from the Me tab).
// Premium: every gift in the app in its realistic render. Entry: buy any of them as a room-entry effect that plays in 3D
// whenever you enter a room; the pieces you own can be sent to someone from the gift panel inside a room (Entry tab).
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { GiftArtwork, rememberGifts } from '../../GiftDrawer';
import GiftWallBackdrop from './GiftWallBackdrop';
import EntryShow from './EntryShow';

type Row = Record<string, any>;
type Api = (path: string, method?: string, body?: Row) => Promise<any>;
const QTY = [1, 5, 10, 20, 50, 99];
const gold = ['#F7E2A8', '#D9A845', '#9A6A1C'] as const;

export default function PremiumGifts({ api, user, mode, top = 0, bottom = 0, onBack, onSwitch, onWallet, onUser }: {
  api: Api; user: Row; mode: 'premium' | 'entry'; top?: number; bottom?: number; onBack: () => void; onSwitch: (m: 'premium' | 'entry') => void; onWallet: () => void; onUser: (u: Row) => void;
}) {
  const { width } = useWindowDimensions();
  const [gifts, setGifts] = useState<Row[]>([]); const [cats, setCats] = useState<string[]>([]); const [cat, setCat] = useState('All');
  const [mine, setMine] = useState<Row | null>(null); const [tab, setTab] = useState<'shop' | 'mine'>('shop');
  const [picked, setPicked] = useState<Row | null>(null); const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [done, setDone] = useState(''); const [preview, setPreview] = useState<Row | null>(null);
  const load = async () => {
    setError('');
    try { const [catalog, owned] = await Promise.all([api('/gifts/catalog'), api('/me/entry-gifts')]); const list = catalog.gifts.filter((g: Row) => g.category !== 'Parcel' && !g.giphy); rememberGifts(list); setGifts(list); setCats(['All', ...catalog.categories.filter((c: string) => c !== 'Parcel')]); setMine(owned); }
    catch (e: any) { setError(e.message); }
  };
  useEffect(() => { load(); }, []);
  const shown = useMemo(() => cat === 'All' ? gifts : gifts.filter(g => g.category === cat), [gifts, cat]);
  const cols = width >= 520 ? 4 : 3; const cell = Math.floor((Math.min(width, 560) - 28 - (cols - 1) * 10) / cols);
  const run = async (fn: () => Promise<void>) => { if (busy) return; setBusy(true); setError(''); try { await fn(); } catch (e: any) { setError(e.message); } finally { setBusy(false); } };
  const buy = () => run(async () => { const g = picked!; const data = await api('/entry-gifts/buy', 'POST', { giftId: g.id, quantity: qty }); setMine(data); onUser({ ...user, coins: data.coins }); setPicked(null); setDone(`${qty} × ${g.name} added to your entry gifts.`); setTab('mine'); onSwitch('entry'); });
  const equip = (giftId: string | null) => run(async () => setMine(await api('/entry-gifts/equip', 'POST', { giftId })));
  const owned = (id: string) => mine?.items?.find((i: Row) => i.giftId === id)?.quantity || 0;
  const entry = mode === 'entry';

  const header = <View style={{ paddingTop: top + 6 }}>
    <View style={st.bar}><Pressable accessibilityLabel="Go back" onPress={onBack} style={st.back}><Ionicons name="chevron-back" size={26} color="#F6E7C8" /></Pressable><Text style={st.title}>{entry ? 'Entry Gift' : 'Premium Gift'}</Text><Pressable accessibilityLabel="Wallet" onPress={onWallet} style={st.coins}><MaterialCommunityIcons name="circle-multiple" size={15} color="#E7C27A" /><Text style={st.coinText}>{(user.coins || 0).toLocaleString()}</Text></Pressable></View>
    <View style={st.switch}>{(['premium', 'entry'] as const).map(m => <Pressable key={m} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} onPress={() => onSwitch(m)} style={{ flex: 1 }}>{mode === m ? <LinearGradient colors={gold} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.switchOn}><Text style={st.switchOnText}>{m === 'premium' ? 'Premium Gift' : 'Entry Gift'}</Text></LinearGradient> : <View style={st.switchOff}><Text style={st.switchOffText}>{m === 'premium' ? 'Premium Gift' : 'Entry Gift'}</Text></View>}</Pressable>)}</View>
    {entry && <View style={[st.switch, { marginTop: 8 }]}>{(['shop', 'mine'] as const).map(t => <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => setTab(t)} style={[st.subTab, tab === t && st.subTabOn]}><Text style={[st.subTabText, tab === t && { color: '#F6E0B0' }]}>{t === 'shop' ? 'Buy entry gifts' : `My entry gifts${mine?.items?.length ? ' · ' + mine.items.length : ''}`}</Text></Pressable>)}</View>}
    {entry && tab === 'shop' && <Text style={st.note}>Buy a gift and it plays in 3D every time you enter a room. Buy more pieces to send them to friends from the gift panel in a room.</Text>}
    {!!done && <View style={st.done}><Ionicons name="checkmark-circle" size={15} color="#A9DDB4" /><Text style={st.doneText}>{done}</Text></View>}
    {!!error && <Text style={st.error}>{error}</Text>}
    {(!entry || tab === 'shop') && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 14, paddingVertical: 10 }}>{cats.map(c => <Pressable key={c} accessibilityRole="tab" accessibilityState={{ selected: cat === c }} onPress={() => setCat(c)} style={[st.chip, cat === c && st.chipOn]}><Text style={[st.chipText, cat === c && { color: '#2E2210' }]}>{c}</Text></Pressable>)}</ScrollView>}
  </View>;

  const card = ({ item: g }: { item: Row }) => { const n = owned(g.id); return <Pressable accessibilityRole="button" accessibilityLabel={`${g.name}, ${g.cost} coins`} onPress={() => { setPicked(g); setQty(1); setDone(''); }} style={({ pressed }) => [st.card, { width: cell }, pressed && { transform: [{ scale: .97 }] }]}>
    <LinearGradient colors={['#3A2614', '#1C120A']} style={StyleSheet.absoluteFill} />
    {n > 0 && <View style={st.ownBadge}><Text style={st.ownText}>×{n}</Text></View>}
    <GiftArtwork id={g.id} size={cell - 22} prefer3d animated={false} />
    <Text numberOfLines={1} style={st.name}>{g.name}</Text>
    <View style={st.price}><MaterialCommunityIcons name="circle-multiple" size={11} color="#E7C27A" /><Text style={st.priceText}>{g.cost.toLocaleString()}</Text></View>
  </Pressable>; };

  const myList = <ScrollView contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: bottom + 30 }}>
    {mine?.items?.map((i: Row) => <View key={i.giftId} style={st.row}>
      <GiftArtwork id={i.giftId} size={64} prefer3d animated={false} />
      <View style={{ flex: 1, gap: 3 }}><Text style={st.rowName} numberOfLines={1}>{i.gift?.name}</Text><Text style={st.rowSub}>You own ×{i.quantity}{i.equipped ? ' · Showing on entry' : ''}</Text></View>
      <Pressable accessibilityRole="button" onPress={() => setPreview({ key: Date.now(), user, entryGift: i.giftId })} style={st.ghost}><Ionicons name="play" size={15} color="#F2D9A5" /></Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => equip(i.equipped ? null : i.giftId)}>{i.equipped ? <View style={st.ghostWide}><Text style={st.ghostText}>Remove</Text></View> : <LinearGradient colors={gold} style={st.useBtn}><Text style={st.useText}>Use</Text></LinearGradient>}</Pressable>
    </View>)}
    {mine && !mine.items?.length && <View style={st.empty}><MaterialCommunityIcons name="gift-open-outline" size={38} color="#C9A766" /><Text style={st.rowName}>No entry gifts yet</Text><Text style={st.rowSub}>Pick one in "Buy entry gifts". It will play in 3D whenever you enter a room.</Text></View>}
    {!!mine?.items?.length && <View style={st.tip}><Ionicons name="information-circle-outline" size={16} color="#D8B878" /><Text style={[st.rowSub, { flex: 1 }]}>To send entry gifts to someone, open the gift panel in a room and choose the Entry tab. You can send as many as you own.</Text></View>}
  </ScrollView>;

  return <View style={{ flex: 1, backgroundColor: '#1A0F07' }}>
    <GiftWallBackdrop />
    {header}
    {!gifts.length && !error ? <ActivityIndicator color="#E7C27A" style={{ marginTop: 40 }} />
      : entry && tab === 'mine' ? myList
      : <FlatList key={cols} data={shown} numColumns={cols} keyExtractor={g => g.id} renderItem={card} columnWrapperStyle={{ gap: 10 }} contentContainerStyle={{ paddingHorizontal: 14, gap: 10, paddingBottom: bottom + 30 }} initialNumToRender={18} windowSize={7} />}

    <Modal transparent visible={!!picked && !preview} animationType="fade" onRequestClose={() => setPicked(null)}>
      <Pressable style={st.backdrop} onPress={() => setPicked(null)}><Pressable style={st.sheet} onPress={() => {}}>
        <LinearGradient colors={['#3B2712', '#170E06']} style={[StyleSheet.absoluteFill, { borderRadius: 22 }]} />
        <Pressable accessibilityLabel="Close" onPress={() => setPicked(null)} style={st.close}><Ionicons name="close" size={20} color="#D9C39A" /></Pressable>
        {picked && <>
          <View style={st.stage}><LinearGradient colors={['#F6D98A55', '#00000000']} style={st.halo} /><GiftArtwork id={picked.id} size={170} prefer3d /></View>
          <Text style={st.sheetTitle}>{picked.name}</Text>
          <Text style={st.rowSub}>{picked.category} · {picked.cost.toLocaleString()} coins each{owned(picked.id) ? ` · You own ×${owned(picked.id)}` : ''}</Text>
          <Text style={[st.fieldLabel, { marginTop: 14 }]}>HOW MANY ENTRY GIFTS?</Text>
          <View style={st.qtyRow}>{QTY.map(n => <Pressable key={n} accessibilityRole="button" onPress={() => setQty(n)} style={[st.qty, qty === n && st.qtyOn]}><Text style={[st.qtyText, qty === n && { color: '#2E2210' }]}>×{n}</Text></Pressable>)}</View>
          <Text style={st.total}>Total {(picked.cost * qty).toLocaleString()} coins</Text>
          {(user.level || 1) < (picked.minLevel || 1) ? <Text style={st.error}>Reach level {picked.minLevel} to buy this one.</Text> : null}
          {!!error && <Text style={st.error}>{error}</Text>}
          <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch', marginTop: 6 }}>
            <Pressable accessibilityRole="button" onPress={() => setPreview({ key: Date.now(), user, entryGift: picked.id })} style={[st.ghostWide, { flex: 1, paddingVertical: 13 }]}><Text style={st.ghostText}>Preview entry</Text></Pressable>
            {picked.cost * qty > (user.coins || 0) ? <Pressable accessibilityRole="button" onPress={() => { setPicked(null); onWallet(); }} style={{ flex: 1.3 }}><LinearGradient colors={gold} style={st.buy}><Text style={st.buyText}>Add coins</Text></LinearGradient></Pressable>
              : <Pressable accessibilityRole="button" disabled={busy || (user.level || 1) < (picked.minLevel || 1)} onPress={buy} style={{ flex: 1.3, opacity: busy || (user.level || 1) < (picked.minLevel || 1) ? .5 : 1 }}><LinearGradient colors={gold} style={st.buy}><Text style={st.buyText}>{busy ? 'Buying…' : 'Buy as Entry Gift'}</Text></LinearGradient></Pressable>}
          </View>
        </>}
      </Pressable></Pressable>
    </Modal>
    {preview && <EntryShow key={preview.key} event={preview} onDone={() => setPreview(null)} />}
  </View>;
}

const st = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 48 },
  back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', color: '#F6E7C8', fontSize: 19, fontWeight: '800', letterSpacing: .3 },
  coins: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#00000055', borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6, borderWidth: .5, borderColor: '#E7C27A55' },
  coinText: { color: '#F6E2B6', fontWeight: '700', fontSize: 13 },
  switch: { flexDirection: 'row', gap: 8, marginHorizontal: 14, marginTop: 4 },
  switchOn: { borderRadius: 14, paddingVertical: 11, alignItems: 'center' },
  switchOnText: { color: '#2E2210', fontWeight: '800', fontSize: 15 },
  switchOff: { borderRadius: 14, paddingVertical: 11, alignItems: 'center', borderWidth: 1, borderColor: '#E7C27A66', backgroundColor: '#00000040' },
  switchOffText: { color: '#E9D3A6', fontWeight: '700', fontSize: 15 },
  subTab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderBottomWidth: 2, borderColor: 'transparent' },
  subTabOn: { borderColor: '#E7C27A' },
  subTabText: { color: '#B9A483', fontWeight: '700', fontSize: 13.5 },
  note: { color: '#CDB894', fontSize: 12.5, marginHorizontal: 16, marginTop: 8, lineHeight: 17 },
  done: { flexDirection: 'row', gap: 6, alignItems: 'center', marginHorizontal: 16, marginTop: 8 },
  doneText: { color: '#BFE5C6', fontSize: 13, flex: 1 },
  error: { color: '#FF9C9C', fontSize: 13, marginHorizontal: 16, marginTop: 6, textAlign: 'center' },
  chip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 16, backgroundColor: '#00000050', borderWidth: .5, borderColor: '#E7C27A55' },
  chipOn: { backgroundColor: '#E7C27A' },
  chipText: { color: '#E9D3A6', fontSize: 13, fontWeight: '700' },
  card: { borderRadius: 16, overflow: 'hidden', alignItems: 'center', paddingTop: 10, paddingBottom: 8, borderWidth: 1, borderColor: '#E7C27A40' },
  ownBadge: { position: 'absolute', top: 6, right: 6, zIndex: 2, backgroundColor: '#E7C27A', borderRadius: 9, paddingHorizontal: 6, paddingVertical: 1 },
  ownText: { color: '#2E2210', fontSize: 10.5, fontWeight: '800' },
  name: { color: '#F6E7C8', fontSize: 12, fontWeight: '700', marginTop: 4, paddingHorizontal: 4 },
  price: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  priceText: { color: '#E7C27A', fontSize: 11.5, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#00000055', borderRadius: 16, padding: 10, borderWidth: .5, borderColor: '#E7C27A44' },
  rowName: { color: '#F6E7C8', fontSize: 15, fontWeight: '800' },
  rowSub: { color: '#CDB894', fontSize: 12.5, lineHeight: 17 },
  ghost: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E7C27A77' },
  ghostWide: { borderRadius: 14, paddingHorizontal: 13, paddingVertical: 8, alignItems: 'center', borderWidth: 1, borderColor: '#E7C27A88' },
  ghostText: { color: '#F2D9A5', fontWeight: '700', fontSize: 13.5 },
  useBtn: { borderRadius: 14, paddingHorizontal: 18, paddingVertical: 9 },
  useText: { color: '#2E2210', fontWeight: '800' },
  empty: { alignItems: 'center', gap: 8, padding: 30 },
  tip: { flexDirection: 'row', gap: 8, padding: 12, borderRadius: 14, backgroundColor: '#00000040' },
  backdrop: { flex: 1, backgroundColor: '#000000B0', justifyContent: 'center', padding: 18 },
  sheet: { borderRadius: 22, padding: 18, alignItems: 'center', borderWidth: 1, borderColor: '#E7C27A66', maxWidth: 420, width: '100%', alignSelf: 'center' },
  close: { position: 'absolute', right: 10, top: 10, zIndex: 3, padding: 6 },
  stage: { width: 200, height: 200, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 200, height: 200, borderRadius: 100 },
  sheetTitle: { color: '#FBEBC9', fontSize: 21, fontWeight: '900', marginTop: 4 },
  fieldLabel: { color: '#B9A483', fontSize: 11.5, fontWeight: '800', letterSpacing: 1 },
  qtyRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 8 },
  qty: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 12, borderWidth: 1, borderColor: '#E7C27A66' },
  qtyOn: { backgroundColor: '#E7C27A' },
  qtyText: { color: '#F0DBB0', fontWeight: '800' },
  total: { color: '#F6E2B6', fontSize: 15, fontWeight: '800', marginTop: 12 },
  buy: { borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  buyText: { color: '#2E2210', fontWeight: '900', fontSize: 15 },
});
