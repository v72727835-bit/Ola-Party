// Gift Wall: every gift in the app, lit up once this person has received it (or sent it, on the Send tab).
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { GiftArtwork, rememberGifts } from '../../GiftDrawer';
import { Photo } from '../components/ui';

type Row = Record<string, any>;
type Api = (path: string, method?: string, body?: Row) => Promise<any>;
const SORTS = ['Default order', 'Price: high to low', 'Price: low to high', 'Most received'] as const;

export default function GiftWallScreen({ api, userId, selfId, onRank, onSendGift }: { api: Api; userId: string; selfId?: string; onRank: () => void; onSendGift?: () => void }) {
  const { width } = useWindowDimensions();
  const [data, setData] = useState<Row | null>(null); const [error, setError] = useState('');
  const [side, setSide] = useState<'received' | 'sent'>('received'); const [litOnly, setLitOnly] = useState(false);
  const [sort, setSort] = useState<(typeof SORTS)[number]>('Default order'); const [sortOpen, setSortOpen] = useState(false);
  const [help, setHelp] = useState(false); const [picked, setPicked] = useState<Row | null>(null); const [top, setTop] = useState<Row[] | null>(null);
  useEffect(() => { setTop(null); if (!picked) return; api(`/users/${userId}/gift-wall/${picked.id}`).then(setTop).catch(() => setTop([])); }, [picked?.id]);
  const load = () => { setError(''); api(`/users/${userId}/gift-wall`).then((d: Row) => { rememberGifts(d.wall || []); setData(d); }).catch((e: Error) => setError(e.message)); };
  useEffect(load, [userId]);

  const list = useMemo(() => {
    let items: Row[] = [...(data?.wall || [])];
    if (litOnly) items = items.filter(g => g[side] > 0);
    if (sort === 'Default order') items.sort((a, b) => (b.cost - a.cost) || a.name.localeCompare(b.name));
    if (sort === 'Price: high to low') items.sort((a, b) => b.cost - a.cost);
    if (sort === 'Price: low to high') items.sort((a, b) => a.cost - b.cost);
    if (sort === 'Most received') items.sort((a, b) => b[side] - a[side] || b.cost - a.cost);
    return items;
  }, [data, side, litOnly, sort]);
  const gallery = useMemo(() => (data?.wall || []).filter((g: Row) => g[side] > 0).sort((a: Row, b: Row) => b.cost - a.cost).slice(0, 3), [data, side]);

  if (error) return <View style={st.center}><Text style={st.muted}>{error}</Text><Pressable onPress={load} style={st.retry}><Text style={st.retryText}>Try again</Text></Pressable></View>;
  if (!data) return <View style={st.center}><ActivityIndicator color="#F2C46D" /></View>;
  const mine = data.user?.id === selfId;
  const cell = Math.floor((Math.min(width, 520) - 32 - 3 * 10) / 4);

  return <View style={{ gap: 14 }}>
    <LinearGradient colors={['#5A3417', '#2E1A0D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.header}>
      <View style={st.glowA} /><View style={st.glowB} />
      <View style={st.headerTop}>
        <Photo uri={data.user?.photo} name={data.user?.name} size={52} />
        <Text numberOfLines={1} style={st.name}>{data.user?.name}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={data.rank ? `Rank ${data.rank}` : 'Rankings'} onPress={onRank} style={st.rank}>
          <MaterialCommunityIcons name="trophy" size={26} color="#FFD36E" />
          <Text style={st.rankText}>{data.rank ? `No.${data.rank}` : 'Rank'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="About the gift wall" onPress={() => setHelp(true)} style={st.help}><Ionicons name="help-circle-outline" size={22} color="#F3E2C6" /></Pressable>
      </View>
      <View style={st.counts}>
        {(['received', 'sent'] as const).map((k, i) => <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: side === k }} onPress={() => setSide(k)} style={[st.count, i === 0 && st.countDivider]}>
          <Text style={st.countValue}><Text style={side === k ? st.countLit : undefined}>{k === 'received' ? data.litReceived : data.litSent}</Text>/{data.totalGifts}</Text>
          <View style={st.countLabelRow}><MaterialCommunityIcons name={k === 'received' ? 'gift-open-outline' : 'hand-heart-outline'} size={14} color="#E6CFA8" /><Text style={st.countLabel}>{k === 'received' ? 'Gifts received' : 'Gifts sent'}</Text></View>
          <Text style={st.countWorth}>{(k === 'received' ? data.receivedValue : data.sentValue).toLocaleString()} coins</Text>
        </Pressable>)}
      </View>
    </LinearGradient>

    <View style={st.tabs}>{(['received', 'sent'] as const).map(k => <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: side === k }} onPress={() => setSide(k)} style={st.tab}>
      <Text style={[st.tabText, side === k && st.tabOn]}>{k === 'received' ? 'Received' : 'Sent'}</Text>{side === k && <View style={st.tabBar} />}
    </Pressable>)}</View>

    <Pressable accessibilityRole="button" accessibilityLabel="Gift gallery: show only lit up gifts" onPress={() => setLitOnly(true)}>
      <LinearGradient colors={['#7A4A1E', '#4A2A12']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={st.gallery}>
        <View style={{ flex: 1 }}><Text style={st.galleryTitle}>Gift gallery</Text><Text style={st.gallerySub}>{gallery.length ? (side === 'received' ? 'Most precious gifts received' : 'Most precious gifts sent') : side === 'received' ? 'No gifts received yet' : 'No gifts sent yet'}</Text></View>
        {gallery.map((g: Row) => <View key={g.id} style={st.galleryItem}><GiftArtwork id={g.id} size={54} /></View>)}
        <Ionicons name="chevron-forward" size={18} color="#F3E2C6" />
      </LinearGradient>
    </Pressable>

    <View style={st.filterRow}>
      {[false, true].map(lit => <Pressable key={String(lit)} accessibilityRole="tab" accessibilityState={{ selected: litOnly === lit }} onPress={() => setLitOnly(lit)}><Text style={[st.filter, litOnly === lit && st.filterOn]}>{lit ? `Lit up (${side === 'received' ? data.litReceived : data.litSent})` : 'All gifts'}</Text></Pressable>)}
      <View style={{ flex: 1 }} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Sort: ${sort}`} onPress={() => setSortOpen(!sortOpen)} style={st.sortBtn}><Text style={st.sortText}>{sort}</Text><MaterialCommunityIcons name="sort" size={16} color="#D9C2A0" /></Pressable>
    </View>
    {sortOpen && <View style={st.sortMenu}>{SORTS.map(o => <Pressable key={o} onPress={() => { setSort(o); setSortOpen(false); }} style={st.sortItem}><Text style={[st.sortText, o === sort && { color: '#FFD36E', fontWeight: '700' }]}>{o}</Text>{o === sort && <Ionicons name="checkmark" size={14} color="#FFD36E" />}</Pressable>)}</View>}

    <View style={st.grid}>
      {list.map(g => { const n = g[side]; const lit = n > 0;
        return <Pressable key={g.id} accessibilityRole="button" accessibilityLabel={`${g.name}, ${g.cost} coins, ${lit ? `${n} ${side}` : 'not lit up'}${g.available ? '' : ', not available'}`} onPress={() => setPicked(g)} style={[st.cell, { width: cell }, lit && st.cellLit]}>
          {!!g.tier && <View style={[st.tier, g.tier === 'SVIP' && st.tierS]}><Text style={st.tierText}>{g.tier}</Text></View>}
          <View style={{ opacity: lit ? 1 : .38 }}><GiftArtwork id={g.id} size={cell - 14} animated={false} /></View>
          {lit && <Text style={st.times}>×{n}</Text>}
          <View style={st.price}><MaterialCommunityIcons name="circle-multiple" size={11} color="#FFC94D" /><Text style={st.priceText}>{g.cost.toLocaleString()}</Text></View>
          {!g.available && <Text style={st.na}>Not available</Text>}
        </Pressable>; })}
      {!list.length && <View style={[st.center, { width: '100%' }]}><Ionicons name="sparkles-outline" size={26} color="#C9A97E" /><Text style={st.muted}>{side === 'received' ? 'Gifts light up here once they are received.' : 'Gifts light up here once they are sent.'}</Text></View>}
    </View>

    <Modal transparent visible={!!picked || help} animationType="fade" onRequestClose={() => { setPicked(null); setHelp(false); }}>
      <Pressable style={st.backdrop} onPress={() => { setPicked(null); setHelp(false); }}>
        <View style={st.sheet}>
          {help ? <>
            <Text style={st.sheetTitle}>About the gift wall</Text>
            <Text style={st.sheetText}>Every gift in the app has a place on the wall. A gift lights up the first time it is received (Received) or sent (Sent), and its count goes up each time after that.</Text>
            <Text style={st.sheetText}>VIP and SVIP gifts come from the Privilege, Ultra Star and Fame collections. Gifts marked “Not available” are not in the shop right now but stay on the wall.</Text>
            <Text style={st.sheetText}>Rank is your place by the value of gifts received.</Text>
          </> : picked && <>
            <View style={{ alignItems: 'center' }}><GiftArtwork id={picked.id} size={150} animated /></View>
            <Text style={st.sheetTitle}>{picked.name}</Text>
            <Text style={st.sheetText}>{picked.category}{picked.tier ? ` · ${picked.tier}` : ''} · {picked.cost.toLocaleString()} coins</Text>
            <Text style={st.sheetText}>Received ×{picked.received} · Sent ×{picked.sent}</Text>
            {picked.received > 0 && <View style={st.topBox}><Text style={st.topTitle}>Top senders</Text>
              {!top ? <ActivityIndicator color="#F2C46D" /> : top.map((r, i) => <View key={r.user.id} style={st.topRow}><Text style={[st.topNo, i < 3 && { color: '#FFD36E' }]}>{i + 1}</Text><Photo uri={r.user.photo} name={r.user.name} size={28} /><Text numberOfLines={1} style={st.topName}>{r.user.name}</Text><Text style={st.topQty}>×{r.quantity}</Text></View>)}
            </View>}
            {!picked.available ? <Text style={st.na}>Not available in the shop right now</Text> : !mine && onSendGift && <Pressable onPress={() => { setPicked(null); onSendGift(); }} style={st.retry}><Text style={st.retryText}>Send {data.user?.name?.split(' ')[0]} a gift</Text></Pressable>}
          </>}
        </View>
      </Pressable>
    </Modal>
  </View>;
}

const st = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 40 },
  muted: { color: '#C9B293', fontSize: 13, textAlign: 'center' },
  retry: { marginTop: 6, alignSelf: 'center', backgroundColor: '#F2C46D', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20 },
  retryText: { color: '#3A220C', fontWeight: '800' },
  header: { borderRadius: 18, padding: 14, borderWidth: 1, borderColor: '#F5C77A55', overflow: 'hidden' },
  glowA: { position: 'absolute', width: 160, height: 160, borderRadius: 80, backgroundColor: '#FFB54722', top: -60, right: -30 },
  glowB: { position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: '#FF7A3D18', bottom: -50, left: -20 },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flex: 1, color: '#FFF3DE', fontSize: 18, fontWeight: '800' },
  rank: { alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, backgroundColor: '#00000025' },
  rankText: { color: '#FFE3A3', fontSize: 10, fontWeight: '800' },
  help: { padding: 4 },
  counts: { flexDirection: 'row', marginTop: 14 },
  count: { flex: 1, alignItems: 'center', gap: 3 },
  countDivider: { borderRightWidth: 1, borderColor: '#F5C77A33' },
  countValue: { color: '#E9D6B8', fontSize: 22, fontWeight: '800' },
  countLit: { color: '#FFD36E' },
  countLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  countLabel: { color: '#E6CFA8', fontSize: 12 },
  countWorth: { color: '#B89B76', fontSize: 10 },
  tabs: { flexDirection: 'row', justifyContent: 'center', gap: 50 },
  tab: { alignItems: 'center', paddingVertical: 4 },
  tabText: { color: '#A58C6C', fontSize: 16, fontWeight: '600' },
  tabOn: { color: '#FFF3DE', fontWeight: '800' },
  tabBar: { width: 22, height: 3, borderRadius: 2, backgroundColor: '#FFD36E', marginTop: 4 },
  gallery: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: '#F5C77A66', minHeight: 74 },
  galleryTitle: { color: '#FFF0D2', fontSize: 16, fontWeight: '800' },
  gallerySub: { color: '#D8BC93', fontSize: 11, marginTop: 2 },
  galleryItem: { width: 54, height: 54 },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  filter: { color: '#A58C6C', fontSize: 14, fontWeight: '600' },
  filterOn: { color: '#FFF3DE', fontWeight: '800' },
  sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sortText: { color: '#D9C2A0', fontSize: 12 },
  sortMenu: { alignSelf: 'flex-end', backgroundColor: '#3A2412', borderRadius: 12, borderWidth: 1, borderColor: '#F5C77A44', paddingVertical: 4, marginTop: -6 },
  sortItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, paddingHorizontal: 14, paddingVertical: 9 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { alignItems: 'center', paddingTop: 12, paddingBottom: 8, borderRadius: 12, backgroundColor: '#FFFFFF0A', borderWidth: 1, borderColor: '#FFFFFF10' },
  cellLit: { backgroundColor: '#F5B44A1F', borderColor: '#F5C77A66' },
  tier: { position: 'absolute', top: -7, right: -2, zIndex: 2, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: '#B98A2E' },
  tierS: { backgroundColor: '#8D4BD6' },
  tierText: { color: '#FFF6DF', fontSize: 9, fontWeight: '900', letterSpacing: .4 },
  times: { position: 'absolute', top: 4, left: 6, color: '#FFD36E', fontSize: 11, fontWeight: '900' },
  price: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4 },
  priceText: { color: '#F3E2C6', fontSize: 11, fontWeight: '700' },
  na: { color: '#B39D82', fontSize: 9, marginTop: 2, textAlign: 'center' },
  backdrop: { flex: 1, backgroundColor: '#0B0603CC', alignItems: 'center', justifyContent: 'center', padding: 26 },
  sheet: { width: '100%', maxWidth: 380, backgroundColor: '#2E1C0E', borderRadius: 20, padding: 20, gap: 10, borderWidth: 1, borderColor: '#F5C77A55' },
  topBox: { gap: 8, backgroundColor: '#00000025', borderRadius: 12, padding: 10 }, topTitle: { color: '#FFE3A3', fontSize: 12, fontWeight: '800' }, topRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, topNo: { width: 16, color: '#C9B293', fontWeight: '900', textAlign: 'center' }, topName: { flex: 1, color: '#F3E2C6', fontSize: 13 }, topQty: { color: '#FFD36E', fontWeight: '800' },
  sheetTitle: { color: '#FFF0D2', fontSize: 18, fontWeight: '800', textAlign: 'center' },
  sheetText: { color: '#E3CBA6', fontSize: 13, lineHeight: 19, textAlign: 'center' },
});
