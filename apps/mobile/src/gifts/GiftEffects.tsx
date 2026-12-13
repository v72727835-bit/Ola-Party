// Everything a gift does on screen after it is sent: it flies to the person, a combo banner counts it up,
// big gifts take over the screen, GIF gifts play full size, and very large gifts get a banner in every room.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { GiftArtwork, giftMetadata } from '../../GiftDrawer';
import { giftMotionKind } from '../../giftMotion';
import { Photo } from '../components/ui';
import { measureGiftTarget, onBroadcast, onGift } from './giftBus';
import { playGiftSound } from './giftSounds';
import { GifPlayer } from './giphy';
import { AlphaVideo, alphaVideoSupported } from './AlphaVideo';
import { fetchGiftFile, localGiftFile } from './giftFiles';

type Row = Record<string, any>;
const native = Platform.OS !== 'web';
const COMBO_MS = 3200;
const firstName = (name?: string) => (name || 'Someone').split(' ')[0];

/** A gift is "big" (full-screen) when it is worth a lot, or belongs to a showpiece collection. */
function isBig(e: Row) {
  const meta = giftMetadata(e.giftId) || {};
  const unit = meta.cost ?? (e.amount && e.quantity ? e.amount / e.quantity : 0);
  return !!meta.bigAnim || unit >= (e.bigEffectAt || 1000) || ['Privilege', 'Ultra Star', 'Fame'].includes(meta.category);
}

export default function GiftEffects({ who, selfId }: { who: (id: string) => Row | undefined; selfId?: string }) {
  const { width, height } = useWindowDimensions();
  const [reduceMotion, setReduceMotion] = useState(false);
  const [combos, setCombos] = useState<Row[]>([]);
  const [flights, setFlights] = useState<Row[]>([]);
  const [stage, setStage] = useState<Row | null>(null);
  const [marquee, setMarquee] = useState<Row | null>(null);
  const stageQueue = useRef<Row[]>([]); const marqueeQueue = useRef<Row[]>([]);
  const comboTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pendingCombos = useRef<Row[]>([]);
  const whoRef = useRef(who); whoRef.current = who;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  const nextStage = () => setStage(stageQueue.current.shift() || null);
  const nextMarquee = () => setMarquee(marqueeQueue.current.shift() || null);

  useEffect(() => onGift(raw => {
    const from = raw.from?.name ? raw.from : whoRef.current(raw.fromId) || raw.from || {};
    const to = raw.to?.name ? raw.to : whoRef.current(raw.recipientId) || raw.to || {};
    const e = { ...raw, from, to, quantity: raw.quantity || raw.qty || 1, uid: `${raw.id || raw.key}-${Math.random().toString(36).slice(2, 7)}` };
    // 1. Combo banner: the same sender, gift and recipient add up while the banner is still showing.
    const comboKey = `${from.id || raw.fromId}|${raw.giftId}|${raw.giphy?.id || ''}|${to.id || raw.recipientId}`;
    setCombos(prev => {
      const hit = prev.find(c => c.comboKey === comboKey);
      if (hit) return prev.map(c => c === hit ? { ...c, count: c.count + e.quantity, bump: c.bump + 1 } : c);
      const banner = { ...e, comboKey, count: e.quantity, bump: 0 };
      if (prev.length >= 2) { pendingCombos.current.push(banner); return prev; }
      return [...prev, banner];
    });
    clearTimeout(comboTimers.current[comboKey]);
    comboTimers.current[comboKey] = setTimeout(() => {
      setCombos(prev => {
        const rest = prev.filter(c => c.comboKey !== comboKey);
        const waiting = pendingCombos.current.shift();
        if (waiting) { comboTimers.current[waiting.comboKey] = setTimeout(() => setCombos(p => p.filter(c => c.comboKey !== waiting.comboKey)), COMBO_MS); return [...rest, waiting]; }
        return rest;
      });
    }, COMBO_MS);
    // 2. The gift flies to the person's seat or avatar (when they are on screen).
    if (!reduceMotion && !raw.giphy) {
      // A quantity sends that many gifts: one tap, and they keep flying one after another (up to 30 so a ×999 stays watchable).
      const reps = Math.min(e.quantity, 30);
      Promise.all([measureGiftTarget(to.id || raw.recipientId), measureGiftTarget(from.id || raw.fromId)]).then(([target, source]) => {
        for (let i = 0; i < reps; i++) setTimeout(() => setFlights(prev => [...prev.slice(-5), { ...e, uid: `${e.uid}-${i}`, target, source }]), i * 380);
      });
    }
    // 3. Big gifts and GIF gifts get the whole screen, one at a time.
    if (raw.giphy?.id || isBig(e)) {
      // Full-screen video when the gift has one and it is on the phone; otherwise the drawn show (and fetch the video for next time).
      const big = giftMetadata(raw.giftId)?.bigAnim;
      const video = alphaVideoSupported && !raw.giphy ? localGiftFile(big) : null;
      if (big && !video && alphaVideoSupported) void fetchGiftFile(big);
      stageQueue.current.push(video ? { ...e, video } : e);
      setStage(cur => cur || stageQueue.current.shift() || null);
    } else playGiftSound('gift');
  }), [reduceMotion]);

  useEffect(() => onBroadcast(raw => {
    marqueeQueue.current.push({ ...raw, uid: `${raw.id}-b` });
    setMarquee(cur => cur || marqueeQueue.current.shift() || null);
  }), []);
  useEffect(() => () => Object.values(comboTimers.current).forEach(clearTimeout), []);

  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    {flights.map(f => <Flight key={f.uid} e={f} width={width} height={height} onDone={() => setFlights(prev => prev.filter(x => x.uid !== f.uid))} />)}
    {stage && (stage.giphy?.id ? <GifStage key={stage.uid} e={stage} width={width} height={height} onDone={nextStage} />
      : stage.video && !reduceMotion ? <VideoStage key={stage.uid} e={stage} width={width} height={height} onDone={nextStage} />
      : <BigStage key={stage.uid} e={stage} width={width} height={height} reduceMotion={reduceMotion} onDone={nextStage} />)}
    <View style={[s.comboLane, { top: height * .3 }]}>
      {combos.map(c => <ComboBanner key={c.comboKey} e={c} mine={c.from?.id === selfId} reduceMotion={reduceMotion} />)}
    </View>
    {marquee && <Marquee key={marquee.uid} e={marquee} width={width} onDone={nextMarquee} />}
  </View>;
}

/** Left-side banner: who sent what to whom, with a counter that punches up on every repeat. */
function ComboBanner({ e, mine, reduceMotion }: { e: Row; mine: boolean; reduceMotion: boolean }) {
  const slide = useRef(new Animated.Value(reduceMotion ? 0 : -320)).current;
  const punch = useRef(new Animated.Value(1)).current;
  const shine = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(slide, { toValue: 0, friction: 7, tension: 70, useNativeDriver: native }).start();
    Animated.loop(Animated.timing(shine, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: native })).start();
  }, []);
  useEffect(() => {
    punch.setValue(reduceMotion ? 1 : 1.9);
    Animated.spring(punch, { toValue: 1, friction: 4, tension: 160, useNativeDriver: native }).start();
  }, [e.bump]);
  const giftName = e.giphy ? 'a GIF' : e.customization?.label || e.giftName || giftMetadata(e.giftId)?.name || 'a gift';
  return <Animated.View style={[s.combo, { transform: [{ translateX: slide }] }]}>
    <LinearGradient colors={mine ? ['#F6B94ADD', '#E2557ACC', '#E2557A00'] : ['#7B3DF0DD', '#D9468FCC', '#D9468F00']} start={{ x: 0, y: .5 }} end={{ x: 1, y: .5 }} style={s.comboPill}>
      <Photo uri={e.from?.photo} name={e.from?.name} size={34} />
      <View style={{ width: 118 }}>
        <Text numberOfLines={1} style={s.comboName}>{e.from?.name || 'Someone'}</Text>
        <Text numberOfLines={1} style={s.comboText}>sent {giftName} to {firstName(e.to?.name)}</Text>
      </View>
    </LinearGradient>
    <View style={s.comboGift}>{e.giphy ? <View style={s.gifChip}><Text style={s.gifChipText}>GIF</Text></View> : <GiftArtwork id={e.giftId} size={56} color={e.customization?.color} />}</View>
    <Animated.View style={{ transform: [{ scale: punch }, { rotate: '-6deg' }] }}>
      <Text style={s.comboX}>×<Text style={s.comboCount}>{e.count}</Text></Text>
    </Animated.View>
  </Animated.View>;
}

/** The gift lifts off, arcs over the room and lands on the receiver with a ring of light. */
function Flight({ e, width, height, onDone }: { e: Row; width: number; height: number; onDone: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  const from = e.source || { x: width / 2, y: height - 150 };
  const to = e.target || { x: width / 2, y: height * .36 };
  const peakY = Math.min(from.y, to.y) - 90;
  useEffect(() => {
    playGiftSound('fly');
    Animated.timing(t, { toValue: 1, duration: 1250, easing: Easing.linear, useNativeDriver: native }).start(onDone);
  }, []);
  const steps = [0, .15, .3, .45, .6, .75];
  const x = t.interpolate({ inputRange: [0, .1, .75, 1], outputRange: [from.x, from.x, to.x, to.x] });
  const y = t.interpolate({ inputRange: [0, .1, .42, .75, 1], outputRange: [from.y, from.y - 30, peakY, to.y, to.y] });
  const scale = t.interpolate({ inputRange: [0, .1, .42, .72, .8, 1], outputRange: [.2, 1.15, 1.6, .9, .55, .2] });
  const opacity = t.interpolate({ inputRange: [0, .06, .78, .86], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' });
  const ring = t.interpolate({ inputRange: [0, .74, 1], outputRange: [0, 0, 1] });
  const size = 70;
  return <>
    {steps.slice(1).map((p, i) => <Animated.View key={i} style={[s.trail, {
      opacity: t.interpolate({ inputRange: [0, p, p + .08, p + .3, 1], outputRange: [0, 0, .9, 0, 0], extrapolate: 'clamp' }),
      transform: [{ translateX: Animated.add(x, -4 + (i % 2) * 8) }, { translateY: Animated.add(y, 18) }, { scale: .4 + i * .12 }],
    }]} />)}
    <Animated.View style={[s.ring, { width: (e.target?.size || 64) + 20, height: (e.target?.size || 64) + 20, borderRadius: 999, opacity: ring.interpolate({ inputRange: [0, .2, 1], outputRange: [0, 1, 0] }),
      transform: [{ translateX: to.x - ((e.target?.size || 64) + 20) / 2 }, { translateY: to.y - ((e.target?.size || 64) + 20) / 2 }, { scale: ring.interpolate({ inputRange: [0, 1], outputRange: [.6, 1.5] }) }] }]} />
    <Animated.View style={{ position: 'absolute', left: 0, top: 0, opacity, transform: [{ translateX: Animated.add(x, -size / 2) }, { translateY: Animated.add(y, -size / 2) }, { scale }] }}>
      <GiftArtwork id={e.giftId} size={size} color={e.customization?.color} />
    </Animated.View>
  </>;
}

const PARTICLES = Array.from({ length: 26 }, (_, i) => ({ a: (i / 26) * Math.PI * 2 + (i % 3) * .2, d: 120 + (i * 37) % 110, s: 4 + (i * 7) % 7, delay: (i % 5) * .03 }));
const RAYS = Array.from({ length: 14 }, (_, i) => i);

/** Full-screen show for big gifts: light rays, a burst of sparks and the animated gift in the middle. */
function BigStage({ e, width, height, reduceMotion, onDone }: { e: Row; width: number; height: number; reduceMotion: boolean; onDone: () => void }) {
  const t = useRef(new Animated.Value(0)).current; const spin = useRef(new Animated.Value(0)).current;
  const kind = giftMotionKind[e.giftId] || 'float';
  const meta = giftMetadata(e.giftId) || {};
  const love = kind === 'pulse' || meta.category === 'Relationship';
  const accent = love ? ['#FF5C9A', '#FFB3CF'] : kind === 'fly' ? ['#6FC8FF', '#E3F6FF'] : ['#FFC857', '#FFF1C9'];
  useEffect(() => {
    playGiftSound('grand');
    const spinLoop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: native }));
    spinLoop.start();
    Animated.timing(t, { toValue: 1, duration: reduceMotion ? 2600 : 4200, easing: Easing.linear, useNativeDriver: native }).start(() => { spinLoop.stop(); onDone(); });
    return () => spinLoop.stop();
  }, []);
  const art = Math.min(width * .72, 300);
  const fade = t.interpolate({ inputRange: [0, .06, .86, 1], outputRange: [0, 1, 1, 0] });
  const entry = kind === 'fly'
    ? [{ translateX: t.interpolate({ inputRange: [0, .22, 1], outputRange: [-width * .8, 0, 0] }) }, { translateY: t.interpolate({ inputRange: [0, .22, .5, .75, .86, 1], outputRange: [height * .25, 0, -10, 6, 0, -height * .5] }) }, { rotate: t.interpolate({ inputRange: [0, .22, .86, 1], outputRange: ['-18deg', '0deg', '0deg', '-12deg'] }) }]
    : [{ scale: t.interpolate({ inputRange: [0, .1, .16, .2, .86, 1], outputRange: [.15, 1.18, .94, 1, 1.04, 1.6] }) }, { translateY: t.interpolate({ inputRange: [0, .2, .5, .86], outputRange: [40, 0, -8, 0] }) }];
  const burst = t.interpolate({ inputRange: [0, .1, .55], outputRange: [0, 0, 1], extrapolate: 'clamp' });
  const name = e.customization?.label || e.giftName || meta.name || 'Gift';
  return <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade, alignItems: 'center', justifyContent: 'center' }]}>
    <LinearGradient colors={['#0A061400', '#0A0614CC', '#0A0614E6', '#0A0614CC', '#0A061400']} style={StyleSheet.absoluteFill} />
    {!reduceMotion && <Animated.View style={[s.rays, { width: art * 2.6, height: art * 2.6, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
      {RAYS.map(i => <View key={i} style={[StyleSheet.absoluteFill, { alignItems: 'center', transform: [{ rotate: `${(i * 360) / RAYS.length}deg` }] }]}>
        <LinearGradient colors={[accent[1] + '00', accent[0] + '55', accent[1] + '00']} style={{ width: i % 2 ? 22 : 40, height: '50%' }} />
      </View>)}
    </Animated.View>}
    <View style={[s.halo, { width: art * 1.25, height: art * 1.25, borderRadius: art, backgroundColor: accent[0] + '2E', shadowColor: accent[0] }]} />
    {!reduceMotion && PARTICLES.map((p, i) => <Animated.View key={i} style={{ position: 'absolute', width: p.s * 2, height: p.s * 2,
      opacity: burst.interpolate({ inputRange: [0, p.delay + .05, .7, 1], outputRange: [0, 1, .8, 0], extrapolate: 'clamp' }),
      transform: [{ translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(p.a) * p.d * 1.5] }) }, { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(p.a) * p.d * 1.5 + 40] }) }, { rotate: '45deg' }] }}>
      {love && i % 2 ? <MaterialCommunityIcons name="heart" size={p.s * 2.4} color={accent[i % 2]} /> : <View style={{ flex: 1, borderRadius: 2, backgroundColor: accent[i % 2] }} />}
    </Animated.View>)}
    <Animated.View style={{ transform: reduceMotion ? [] : entry }}><GiftArtwork id={e.giftId} size={art} color={e.customization?.color} /></Animated.View>
    <Animated.View style={[s.plate, { opacity: t.interpolate({ inputRange: [0, .15, .22], outputRange: [0, 0, 1], extrapolate: 'clamp' }), transform: [{ translateY: t.interpolate({ inputRange: [0, .15, .24], outputRange: [20, 20, 0], extrapolate: 'clamp' }) }] }]}>
      <LinearGradient colors={['#2A1640F2', '#3E1A47F2']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.plateInner, { borderColor: accent[0] + '88' }]}>
        <Photo uri={e.from?.photo} name={e.from?.name} size={40} />
        <View style={{ flexShrink: 1 }}>
          <Text numberOfLines={1} style={s.plateTitle}>{e.from?.name || 'Someone'}</Text>
          <Text numberOfLines={1} style={s.plateText}>sent <Text style={{ color: accent[1], fontWeight: '800' }}>{name}</Text>{e.quantity > 1 ? ` ×${e.quantity}` : ''} to {e.to?.name || 'someone special'}</Text>
          {!!e.customization?.message && <Text numberOfLines={1} style={s.plateNote}>“{e.customization.message}”</Text>}
        </View>
        <Photo uri={e.to?.photo} name={e.to?.name} size={40} />
      </LinearGradient>
    </Animated.View>
  </Animated.View>;
}

/** Full-screen alpha MP4 (colour + transparency): the big effect plays over the room, the sender/receiver plate on top. */
function VideoStage({ e, width, height, onDone }: { e: Row; width: number; height: number; onDone: () => void }) {
  const fade = useRef(new Animated.Value(0)).current; const closing = useRef(false);
  useEffect(() => { playGiftSound('grand'); Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: native }).start(); }, []);
  const end = () => { if (closing.current) return; closing.current = true; Animated.timing(fade, { toValue: 0, duration: 260, useNativeDriver: native }).start(onDone); };
  const meta = giftMetadata(e.giftId) || {};
  const name = e.customization?.label || e.giftName || meta.name || 'Gift';
  return <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
    <LinearGradient colors={['#0A061400', '#0A061488', '#0A0614AA', '#0A061488', '#0A061400']} style={StyleSheet.absoluteFill} />
    <View style={StyleSheet.absoluteFill}><AlphaVideo uri={e.video} width={width} height={height} onEnd={end} /></View>
    <View style={s.plate}>
      <LinearGradient colors={['#2A1640F2', '#3E1A47F2']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.plateInner, { borderColor: '#FFC85788' }]}>
        <Photo uri={e.from?.photo} name={e.from?.name} size={40} />
        <View style={{ flexShrink: 1 }}>
          <Text numberOfLines={1} style={s.plateTitle}>{e.from?.name || 'Someone'}</Text>
          <Text numberOfLines={1} style={s.plateText}>sent <Text style={{ color: '#FFF1C9', fontWeight: '800' }}>{name}</Text>{e.quantity > 1 ? ` ×${e.quantity}` : ''} to {e.to?.name || 'someone special'}</Text>
          {!!e.customization?.message && <Text numberOfLines={1} style={s.plateNote}>“{e.customization.message}”</Text>}
        </View>
        <Photo uri={e.to?.photo} name={e.to?.name} size={40} />
      </LinearGradient>
    </View>
  </Animated.View>;
}

/** A GIF gift from GIPHY, played large in the middle of the screen. */
function GifStage({ e, width, height, onDone }: { e: Row; width: number; height: number; onDone: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => { playGiftSound('grand'); Animated.timing(t, { toValue: 1, duration: 4600, easing: Easing.linear, useNativeDriver: native }).start(onDone); }, []);
  const aspect = e.giphy?.aspect || 1;
  const w = Math.min(width * .82, 340); const h = Math.min(w / aspect, height * .45);
  return <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', opacity: t.interpolate({ inputRange: [0, .05, .9, 1], outputRange: [0, 1, 1, 0] }) }]}>
    <LinearGradient colors={['#0A061400', '#0A0614D9', '#0A061400']} style={StyleSheet.absoluteFill} />
    <Animated.View style={{ transform: [{ scale: t.interpolate({ inputRange: [0, .08, .12, .9, 1], outputRange: [.3, 1.06, 1, 1, 1.2] }) }] }}>
      <GifPlayer id={e.giphy.id} style={{ width: h * aspect > w ? w : h * aspect, height: h }} />
    </Animated.View>
    <View style={[s.plate, { position: 'relative', marginTop: 18 }]}><LinearGradient colors={['#2A1640F2', '#3E1A47F2']} style={[s.plateInner, { borderColor: '#C08BFF88' }]}>
      <Photo uri={e.from?.photo} name={e.from?.name} size={36} />
      <Text numberOfLines={2} style={[s.plateText, { flexShrink: 1 }]}><Text style={s.plateTitle}>{e.from?.name || 'Someone'}</Text>{'\n'}sent a GIF to {e.to?.name || 'someone special'}</Text>
    </LinearGradient></View>
    <Text style={s.powered}>Powered by GIPHY</Text>
  </Animated.View>;
}

/** Banner that crosses the top of every screen for very large gifts. */
function Marquee({ e, width, onDone }: { e: Row; width: number; onDone: () => void }) {
  const x = useRef(new Animated.Value(width)).current; const [textWidth, setTextWidth] = useState(0);
  useEffect(() => {
    if (!textWidth) return;
    Animated.timing(x, { toValue: -textWidth - 40, duration: Math.max(6000, (width + textWidth) * 11), easing: Easing.linear, useNativeDriver: native }).start(onDone);
  }, [textWidth]);
  return <View style={s.marquee}><LinearGradient colors={['#FFB800E6', '#FF5C9AE6', '#8B3DFFE6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.marqueeBar}>
    <Animated.View onLayout={ev => setTextWidth(ev.nativeEvent.layout.width)} style={[s.marqueeRow, { transform: [{ translateX: x }] }]}>
      <MaterialCommunityIcons name="crown" size={18} color="#FFF6D8" />
      <Text style={s.marqueeText}><Text style={{ fontWeight: '900' }}>{e.from?.name}</Text> sent <Text style={{ fontWeight: '900', color: '#FFF1A8' }}>{e.giftName}{e.quantity > 1 ? ` ×${e.quantity}` : ''}</Text> to <Text style={{ fontWeight: '900' }}>{e.to?.name}</Text></Text>
      {!!e.giftId && <GiftArtwork id={e.giftId} size={30} />}
    </Animated.View>
  </LinearGradient></View>;
}

const s = StyleSheet.create({
  comboLane: { position: 'absolute', left: 6, gap: 10 },
  combo: { flexDirection: 'row', alignItems: 'center', height: 54 },
  comboPill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4, paddingRight: 34, height: 44, borderRadius: 22 },
  comboName: { color: 'white', fontSize: 12, fontWeight: '800' },
  comboText: { color: '#FFE8F3', fontSize: 10, marginTop: 1 },
  comboGift: { marginLeft: -36, width: 60, alignItems: 'center' },
  comboX: { color: '#FFE27A', fontSize: 18, fontWeight: '900', fontStyle: 'italic', textShadowColor: '#B2321F', textShadowRadius: 3, textShadowOffset: { width: 1, height: 1 }, marginLeft: 2 },
  comboCount: { fontSize: 30, letterSpacing: -.5 },
  gifChip: { width: 46, height: 30, borderRadius: 8, backgroundColor: '#121016', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#C08BFF' },
  gifChipText: { color: 'white', fontWeight: '900', fontSize: 12, letterSpacing: 1 },
  trail: { position: 'absolute', left: 0, top: 0, width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFE7A8' },
  ring: { position: 'absolute', left: 0, top: 0, borderWidth: 3, borderColor: '#FFD36E' },
  rays: { position: 'absolute' },
  halo: { position: 'absolute', shadowOpacity: .9, shadowRadius: 60, shadowOffset: { width: 0, height: 0 } },
  plate: { position: 'absolute', bottom: '17%', left: 16, right: 16, alignItems: 'center' },
  plateInner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 30, borderWidth: 1, maxWidth: 420 },
  plateTitle: { color: 'white', fontSize: 14, fontWeight: '800' },
  plateText: { color: '#E9DDF2', fontSize: 12, marginTop: 2 },
  plateNote: { color: '#D7C3DD', fontSize: 11, fontStyle: 'italic', marginTop: 2 },
  powered: { color: '#FFFFFF99', fontSize: 10, marginTop: 10, letterSpacing: .4 },
  marquee: { position: 'absolute', top: 54, left: 0, right: 0, height: 36, overflow: 'hidden' },
  marqueeBar: { flex: 1, justifyContent: 'center' },
  marqueeRow: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  marqueeText: { color: 'white', fontSize: 13 },
});
