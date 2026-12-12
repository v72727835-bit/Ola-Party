// Gift Wall: every gift in the app, lit up once this person has received it (or sent it, on the Send tab).
// Full-screen page over a moving golden palace. Everything from the title down to the "Default order" row stays
// fixed; only the gift grid scrolls.
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, FlatList, Modal, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { GiftArtwork, rememberGifts } from '../../GiftDrawer';
import { Photo } from '../components/ui';
import GiftWallBackdrop, { Shimmer } from './GiftWallBackdrop';

type Row = Record<string, any>;
type Api = (path: string, method?: string, body?: Row) => Promise<any>;
type Side = 'received' | 'sent';
const SORTS = ['Default order', 'Price: high to low', 'Price: low to high', 'Most received'] as const;
const native = Platform.OS !== 'web';
const GAP = 10; const PAD = 14;

export default function GiftWallScreen({ api, userId, selfId, onRank, onSendGift, onBack, top = 0, bottom = 0 }: {
  api: Api; userId: string; selfId?: string; onRank: () => void; onSendGift?: () => void; onBack: () => void; top?: number; bottom?: number;
}) {
  const { width } = useWindowDimensions();
  const [data, setData] = useState<Row | null>(null); const [error, setError] = useState('');
  const [side, setSide] = useState<Side>('received'); const [litOnly, setLitOnly] = useState(false);
  const [sort, setSort] = useState<(typeof SORTS)[number]>('Default order'); const [sortOpen, setSortOpen] = useState(false);
  const [help, setHelp] = useState(false); const [picked, setPicked] = useState<Row | null>(null); const [topSenders, setTopSenders] = useState<Row[] | null>(null);
  const [bannerW, setBannerW] = useState(0); const [fixedH, setFixedH] = useState(0);
  const listRef = useRef<FlatList<Row>>(null);
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => { setTopSenders(null); if (!picked) return; api(`/users/${userId}/gift-wall/${picked.id}`).then(setTopSenders).catch(() => setTopSenders([])); }, [picked?.id]);
  const load = () => { setError(''); api(`/users/${userId}/gift-wall`).then((d: Row) => { rememberGifts(d.wall || []); setData(d); }).catch((e: Error) => setError(e.message)); };
  useEffect(load, [userId]);
  useEffect(() => { if (data) Animated.timing(fade, { toValue: 1, duration: 320, useNativeDriver: native }).start(); }, [!!data]);
  // Changing tab, filter or sort starts the grid from the top again.
  useEffect(() => { listRef.current?.scrollToOffset({ offset: 0, animated: false }); }, [side, litOnly, sort]);

  const list = useMemo(() => {
    let items: Row[] = [...(data?.wall || [])];
    if (litOnly) items = items.filter(g => g[side] > 0);
    if (sort === 'Default order') items.sort((a, b) => (b.cost - a.cost) || a.name.localeCompare(b.name));
    if (sort === 'Price: high to low') items.sort((a, b) => b.cost - a.cost);
    if (sort === 'Price: low to high') items.sort((a, b) => a.cost - b.cost);
    if (sort === 'Most received') items.sort((a, b) => b[side] - a[side] || b.cost - a.cost);
    return items;
  }, [data, side, litOnly, sort]);
  // Gallery: the most precious gifts lit up on this side; filled up to three with the finest gifts still to collect.
  const gallery = useMemo(() => {
    const all: Row[] = [...(data?.wall || [])].sort((a, b) => b.cost - a.cost);
    const lit = all.filter(g => g[side] > 0).slice(0, 3);
    return [...lit, ...all.filter(g => !(g[side] > 0) && g.available).slice(0, 3 - lit.length)];
  }, [data, side]);

  const inner = Math.min(width, 520) - PAD * 2;
  const cell = Math.floor((inner - 3 * GAP) / 4);
  const open = useCallback((g: Row) => setPicked(g), []);
  const renderItem = useCallback(({ item }: { item: Row }) => <GiftCell g={item} side={side} size={cell} onPress={open} />, [side, cell, open]);

  const header = <View style={[st.bar, { paddingTop: top + 6 }]}>
    <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={10} onPress={onBack} style={st.barBtn}><Ionicons name="chevron-back" size={28} color="#FFF4E0" /></Pressable>
    <Text style={st.barTitle}>Gift Wall</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="About the gift wall" hitSlop={10} onPress={() => setHelp(true)} style={st.barBtn}><View style={st.helpRing}><Text style={st.helpQ}>?</Text></View></Pressable>
  </View>;

  if (error || !data) return <View style={st.page}>
    <GiftWallBackdrop />{header}
    <View style={st.center}>{error ? <><Text style={st.muted}>{error}</Text><Pressable onPress={load} style={st.retry}><Text style={st.retryText}>Try again</Text></Pressable></> : <ActivityIndicator size="large" color="#F2C46D" />}</View>
  </View>;

  const mine = data.user?.id === selfId;
  const count = (k: Side) => k === 'received' ? data.litReceived : data.litSent;

  return <View style={st.page}>
    <GiftWallBackdrop />
    {header}
    <Animated.View style={{ flex: 1, opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>
      {/* Fixed part */}
      <View onLayout={e => setFixedH(e.nativeEvent.layout.height)} style={[st.fixed, { width: inner + PAD * 2 }]}>
        <View style={st.card}>
          <LinearGradient colors={['#FFE2A91F', '#FFD08A0A']} style={StyleSheet.absoluteFill} />
          <View style={st.cardTop}>
            <Photo uri={data.user?.photo} name={data.user?.name} size={58} />
            <Text numberOfLines={1} style={st.name}>{data.user?.name}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={data.rank ? `Rank ${data.rank}` : 'Rankings'} onPress={onRank} style={({ pressed }) => [st.rank, pressed && st.pressed]}>
              <LinearGradient colors={['#FFE08A', '#D9902F']} style={st.rankCup}><MaterialCommunityIcons name="trophy" size={22} color="#FFF6DC" /></LinearGradient>
              <LinearGradient colors={['#9A5A1E', '#6A3A12']} style={st.rankTag}><Text style={st.rankText}>{data.rank ? `No.${data.rank}` : 'Rank'}</Text></LinearGradient>
            </Pressable>
          </View>
          <View style={st.counts}>
            {(['received', 'sent'] as const).map((k, i) => <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: side === k }} onPress={() => setSide(k)} style={st.count}>
              <Text style={st.countValue}>{count(k)}/{data.totalGifts}</Text>
              <View style={st.countLabelRow}><MaterialCommunityIcons name={k === 'received' ? 'gift-outline' : 'hand-coin-outline'} size={15} color="#E9D3AE" /><Text style={st.countLabel}>{k === 'received' ? 'Receive Gift' : 'Send Gift'}</Text></View>
              {i === 0 && <LinearGradient colors={['#FFE2A900', '#FFE2A980', '#FFE2A900']} style={st.countDivider} />}
            </Pressable>)}
          </View>
        </View>

        <View style={st.tabs}>
          {(['received', 'sent'] as const).map((k, i) => <React.Fragment key={k}>
            {i === 1 && <View style={st.tabSplit} />}
            <Pressable accessibilityRole="tab" accessibilityState={{ selected: side === k }} onPress={() => setSide(k)} style={st.tab}>
              <Text style={[st.tabText, side === k && st.tabOn]}>{k === 'received' ? 'Receive Gift' : 'Send Gift'}</Text>
              <View style={[st.tabBar, side !== k && { opacity: 0 }]} />
            </Pressable>
          </React.Fragment>)}
        </View>

        <Pressable accessibilityRole="button" accessibilityLabel="Gift gallery: show lit up gifts" onPress={() => setLitOnly(true)} style={({ pressed }) => pressed && st.pressed}>
          <LinearGradient colors={['#9C6630', '#6E4219', '#5A3412']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.gallery} onLayout={e => setBannerW(e.nativeEvent.layout.width)}>
            <Shimmer width={bannerW} height={78} />
            <Corner pos="tl" /><Corner pos="tr" /><Corner pos="bl" /><Corner pos="br" />
            <Text style={st.galleryTitle}>Gift Gallery</Text>
            <View style={{ flex: 1 }} />
            {gallery.map(g => <View key={g.id} style={[st.galleryItem, !(g[side] > 0) && { opacity: .9 }]}><GiftArtwork id={g.id} size={56} /></View>)}
            <Ionicons name="chevron-forward" size={20} color="#FFF0D2" />
          </LinearGradient>
        </Pressable>

        <View style={st.filterRow}>
          {[false, true].map(lit => <Pressable key={String(lit)} hitSlop={8} accessibilityRole="tab" accessibilityState={{ selected: litOnly === lit }} onPress={() => setLitOnly(lit)}>
            <Text style={[st.filter, litOnly === lit && st.filterOn]}>{lit ? 'Gifts lit up' : 'All gifts'}</Text>
          </Pressable>)}
          <View style={{ flex: 1 }} />
          <Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel={`Sort: ${sort}`} onPress={() => setSortOpen(o => !o)} style={st.sortBtn}>
            <Text style={st.sortText}>{sort}</Text><MaterialCommunityIcons name="sort-variant" size={20} color="#F3E2C6" />
          </Pressable>
        </View>
      </View>

      {/* Scrolling gift grid */}
      <FlatList
        ref={listRef}
        data={list}
        key={cell}
        numColumns={4}
        keyExtractor={g => g.id}
        renderItem={renderItem}
        extraData={side}
        style={{ flex: 1 }}
        columnWrapperStyle={{ gap: GAP }}
        contentContainerStyle={[st.grid, { width: inner + PAD * 2, paddingBottom: bottom + 24 }]}
        showsVerticalScrollIndicator={false}
        initialNumToRender={16}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        ListEmptyComponent={<View style={st.center}><Ionicons name="sparkles-outline" size={28} color="#E6C38A" /><Text style={st.muted}>{side === 'received' ? 'Gifts light up here once they are received.' : 'Gifts light up here once they are sent.'}</Text></View>}
      />

      {sortOpen && <>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setSortOpen(false)} />
        <View style={[st.sortMenu, { top: fixedH }]}>{SORTS.map(o => <Pressable key={o} onPress={() => { setSort(o); setSortOpen(false); }} style={({ pressed }) => [st.sortItem, pressed && { backgroundColor: '#FFFFFF10' }]}>
          <Text style={[st.sortText, o === sort && { color: '#FFD36E', fontWeight: '800' }]}>{o}</Text>{o === sort && <Ionicons name="checkmark" size={15} color="#FFD36E" />}
        </Pressable>)}</View>
      </>}
    </Animated.View>

    <Modal transparent visible={!!picked || help} animationType="fade" statusBarTranslucent onRequestClose={() => { setPicked(null); setHelp(false); }}>
      <Pressable style={st.backdrop} onPress={() => { setPicked(null); setHelp(false); }}>
        <Pressable style={st.sheet} onPress={() => {}}>
          {help ? <>
            <Text style={st.sheetTitle}>About the Gift Wall</Text>
            <Text style={st.sheetText}>Every gift in the app has a place on the wall. A gift lights up the first time it is received (Receive Gift) or sent (Send Gift), and its count goes up each time after that.</Text>
            <Text style={st.sheetText}>VIP and SVIP gifts come from the Privilege, Ultra Star and Fame collections. Gifts marked “Not Available” are not in the shop right now but stay on the wall.</Text>
            <Text style={st.sheetText}>Prices are in coins. Rank is your place by the value of gifts received.</Text>
          </> : picked && <>
            <View style={{ alignItems: 'center' }}><GiftArtwork id={picked.id} size={160} animated /></View>
            <Text style={st.sheetTitle}>{picked.name}</Text>
            <View style={st.sheetPrice}><Diamond /><Text style={st.sheetPriceText}>{picked.cost.toLocaleString()}</Text>{!!picked.tier && <Badge tier={picked.tier} inline />}</View>
            <Text style={st.sheetText}>{picked.category} · Received ×{picked.received} · Sent ×{picked.sent}</Text>
            {picked.received > 0 && <View style={st.topBox}><Text style={st.topTitle}>Top senders</Text>
              {!topSenders ? <ActivityIndicator color="#F2C46D" /> : topSenders.map((r, i) => <View key={r.user.id} style={st.topRow}><Text style={[st.topNo, i < 3 && { color: '#FFD36E' }]}>{i + 1}</Text><Photo uri={r.user.photo} name={r.user.name} size={28} /><Text numberOfLines={1} style={st.topName}>{r.user.name}</Text><Text style={st.topQty}>×{r.quantity}</Text></View>)}
            </View>}
            {!picked.available ? <Text style={st.na}>Not Available in the shop right now</Text> : !mine && onSendGift && <Pressable onPress={() => { setPicked(null); onSendGift(); }} style={({ pressed }) => [st.retry, pressed && st.pressed]}><Text style={st.retryText}>Send {data.user?.name?.split(' ')[0]} a gift</Text></Pressable>}
          </>}
        </Pressable>
      </Pressable>
    </Modal>
  </View>;
}

/** One gift on the wall. Memoised so scrolling only draws cells that come into view. */
const GiftCell = memo(function GiftCell({ g, side, size, onPress }: { g: Row; side: Side; size: number; onPress: (g: Row) => void }) {
  const n = g[side] || 0; const lit = n > 0;
  const art = Math.round(size * .92);
  return <Pressable accessibilityRole="button" accessibilityLabel={`${g.name}, ${g.cost} coins, ${lit ? `${n} ${side}` : 'not lit up'}${g.available ? '' : ', not available'}`} onPress={() => onPress(g)}
    style={({ pressed }) => [{ width: size, paddingTop: art * .42 }, pressed && { transform: [{ scale: .95 }] }]}>
    <LinearGradient colors={lit ? ['#9A6630E6', '#5E3816E6'] : ['#6E4524C7', '#3E2412D9']} style={[st.cell, { paddingTop: art * .6 + 6 }, lit && st.cellLit]}>
      <View style={st.price}><Diamond /><Text numberOfLines={1} adjustsFontSizeToFit style={st.priceText}>{g.cost}</Text></View>
      <Text style={[st.na, g.available && { opacity: 0 }]}>Not Available</Text>
      {lit && <Text style={st.times}>×{n}</Text>}
    </LinearGradient>
    <View style={[st.cellArt, { width: art, height: art, left: (size - art) / 2 }]}>
      <GiftArtwork id={g.id} size={art} animated={false} />
    </View>
    {!!g.tier && <Badge tier={g.tier} />}
  </Pressable>;
});

function Badge({ tier, inline }: { tier: string; inline?: boolean }) {
  return <LinearGradient colors={tier === 'SVIP' ? ['#C99A4F', '#8C5F22'] : ['#B98B45', '#7A5220']} style={[st.tier, inline && { position: 'relative', top: 0, right: 0 }]}>
    <Text style={st.tierText}>{tier}</Text>
  </LinearGradient>;
}

/** Yellow cut diamond shown before every price, as in the reference design. */
function Diamond({ size = 15 }: { size?: number }) {
  return <MaterialCommunityIcons name="diamond" size={size} color="#FFC83D" style={{ textShadowColor: '#FF9A00', textShadowRadius: 3 }} />;
}

/** Gold corner bracket on the Gift Gallery banner. */
function Corner({ pos }: { pos: 'tl' | 'tr' | 'bl' | 'br' }) {
  const t = pos[0] === 't'; const l = pos[1] === 'l';
  return <View pointerEvents="none" style={[st.corner, t ? { top: 3 } : { bottom: 3 }, l ? { left: 3 } : { right: 3 }, {
    borderTopWidth: t ? 2 : 0, borderBottomWidth: t ? 0 : 2, borderLeftWidth: l ? 2 : 0, borderRightWidth: l ? 0 : 2,
    borderTopLeftRadius: t && l ? 6 : 0, borderTopRightRadius: t && !l ? 6 : 0, borderBottomLeftRadius: !t && l ? 6 : 0, borderBottomRightRadius: !t && !l ? 6 : 0,
  }]}><View style={[st.cornerGem, t ? { top: -3 } : { bottom: -3 }, l ? { left: -3 } : { right: -3 }]} /></View>;
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#24150B', overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 40 },
  muted: { color: '#E3C9A0', fontSize: 13, textAlign: 'center' },
  pressed: { opacity: .88, transform: [{ scale: .98 }] },
  retry: { marginTop: 6, alignSelf: 'center', backgroundColor: '#F2C46D', paddingHorizontal: 20, paddingVertical: 11, borderRadius: 22 },
  retryText: { color: '#3A220C', fontWeight: '800' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, paddingBottom: 8 },
  barBtn: { width: 44, height: 40, alignItems: 'center', justifyContent: 'center' },
  barTitle: { color: '#FFF7E8', fontSize: 21, fontWeight: '800', textShadowColor: '#00000066', textShadowRadius: 6 },
  helpRing: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: '#FFF4E0', alignItems: 'center', justifyContent: 'center' },
  helpQ: { color: '#FFF4E0', fontSize: 15, fontWeight: '900', marginTop: -1 },
  fixed: { alignSelf: 'center', paddingHorizontal: PAD, gap: 12, zIndex: 2 },
  card: { borderRadius: 14, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, borderWidth: 1, borderColor: '#F3C27E8C', backgroundColor: '#3A22101F', overflow: 'hidden' },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { flex: 1, color: '#FFF6E6', fontSize: 20, fontWeight: '800' },
  rank: { alignItems: 'center', marginTop: -4 },
  rankCup: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#FFF0C0' },
  rankTag: { marginTop: -6, paddingHorizontal: 9, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: '#F4C77A' },
  rankText: { color: '#FFE9B8', fontSize: 11, fontWeight: '800' },
  counts: { flexDirection: 'row', marginTop: 12 },
  count: { flex: 1, alignItems: 'center', gap: 4 },
  countDivider: { position: 'absolute', right: 0, top: 4, bottom: 4, width: 1 },
  countValue: { color: '#FFF4DE', fontSize: 24, fontWeight: '800' },
  countLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  countLabel: { color: '#E9D3AE', fontSize: 13 },
  tabs: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  tabSplit: { width: 1, height: 22, backgroundColor: '#FFE2A955' },
  tab: { alignItems: 'center', paddingVertical: 2, minWidth: 120 },
  tabText: { color: '#C4A985', fontSize: 19, fontWeight: '600' },
  tabOn: { color: '#FFF8EC', fontWeight: '800' },
  tabBar: { width: 24, height: 3, borderRadius: 2, backgroundColor: '#FFF1D2', marginTop: 6 },
  gallery: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 22, paddingRight: 12, height: 78, borderRadius: 12, borderWidth: 1.5, borderColor: '#F0BE72', overflow: 'hidden' },
  galleryTitle: { color: '#FFF3DC', fontSize: 18, fontWeight: '800' },
  galleryItem: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: 16, height: 16, borderColor: '#FFE2A4' },
  cornerGem: { position: 'absolute', width: 5, height: 5, borderRadius: 1, backgroundColor: '#FFF2CF', transform: [{ rotate: '45deg' }] },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 22, paddingVertical: 2 },
  filter: { color: '#B79A76', fontSize: 17, fontWeight: '600' },
  filterOn: { color: '#FFFFFF', fontWeight: '800' },
  sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sortText: { color: '#E8D4B4', fontSize: 13 },
  sortMenu: { position: 'absolute', right: PAD, zIndex: 5, backgroundColor: '#3A2412F5', borderRadius: 12, borderWidth: 1, borderColor: '#F5C77A55', paddingVertical: 4, elevation: 8, shadowColor: '#000', shadowOpacity: .4, shadowRadius: 10 },
  sortItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingHorizontal: 14, paddingVertical: 10 },
  grid: { alignSelf: 'center', paddingHorizontal: PAD, paddingTop: 4, gap: 6 },
  cell: { borderRadius: 12, paddingBottom: 10, alignItems: 'center', borderWidth: 1, borderColor: '#D9A86433' },
  cellLit: { borderColor: '#FFD88A', borderWidth: 1.5 },
  cellArt: { position: 'absolute', top: 0 },
  tier: { position: 'absolute', top: 2, right: -2, zIndex: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, borderBottomLeftRadius: 2 },
  tierText: { color: '#FFF1D0', fontSize: 11, fontWeight: '900', letterSpacing: .3 },
  times: { position: 'absolute', top: 4, left: 7, color: '#FFE08A', fontSize: 11, fontWeight: '900' },
  price: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 4, alignSelf: 'stretch' },
  priceText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', flexShrink: 1 },
  na: { color: '#C9B193', fontSize: 11, marginTop: 4, textAlign: 'center' },
  backdrop: { flex: 1, backgroundColor: '#0B0603CC', alignItems: 'center', justifyContent: 'center', padding: 26 },
  sheet: { width: '100%', maxWidth: 380, backgroundColor: '#2E1C0E', borderRadius: 20, padding: 20, gap: 10, borderWidth: 1, borderColor: '#F5C77A55' },
  sheetPrice: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  sheetPriceText: { color: '#FFF3DE', fontSize: 16, fontWeight: '800' },
  topBox: { gap: 8, backgroundColor: '#00000025', borderRadius: 12, padding: 10 }, topTitle: { color: '#FFE3A3', fontSize: 12, fontWeight: '800' }, topRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, topNo: { width: 16, color: '#C9B293', fontWeight: '900', textAlign: 'center' }, topName: { flex: 1, color: '#F3E2C6', fontSize: 13 }, topQty: { color: '#FFD36E', fontWeight: '800' },
  sheetTitle: { color: '#FFF0D2', fontSize: 18, fontWeight: '800', textAlign: 'center' },
  sheetText: { color: '#E3CBA6', fontSize: 13, lineHeight: 19, textAlign: 'center' },
});
