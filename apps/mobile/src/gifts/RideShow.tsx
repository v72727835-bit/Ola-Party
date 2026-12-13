// Royal Ride entrances: a realistic cut-out ride (AI-made art in assets/rides) driven by a cinematic, code-made
// scene: the ride sweeps across the screen in depth, slows to a hero pose in the centre, then leaves. Each ride
// has its own world: the Rath flies on clouds through golden light, the Dragon breathes embers in a fire glow,
// and the Supercar races in with speed streaks and a mirror-floor reflection.
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Photo } from '../components/ui';

type Row = Record<string, any>;
const native = Platform.OS !== 'web';

type Ride = { art: any; ratio: number; faces: 'left' | 'right'; theme: 'sky' | 'fire' | 'road'; bg: [string, string, string]; accent: string; label: string };
export const RIDES: Record<string, Ride> = {
  'ride-royal-rath': { art: require('../../assets/rides/royal-rath.webp'), ratio: 1400 / 734, faces: 'left', theme: 'sky', bg: ['#1B1030FC', '#5A3A12FA', '#120A04FD'], accent: '#FFD873', label: 'Royal Rath' },
  'ride-dragon-rider': { art: require('../../assets/rides/dragon-rider.webp'), ratio: 922 / 713, faces: 'right', theme: 'fire', bg: ['#08030AFC', '#3A0A06FA', '#0A0303FD'], accent: '#FF7A2E', label: 'Dragon Rider' },
  'ride-black-gold': { art: require('../../assets/rides/black-gold.webp'), ratio: 958 / 513, faces: 'left', theme: 'road', bg: ['#020306FD', '#141A26FA', '#050507FD'], accent: '#F5C451', label: 'Black Gold Supercar' },
};
export const isRide = (id?: string) => !!id && !!RIDES[id];
export const rideArt = (id?: string) => (id && RIDES[id]?.art) || null;

// A ride picture on its own, for shop and list rows.
export function RideArtwork({ id, size }: { id: string; size: number }) {
  const r = RIDES[id];
  if (!r) return null;
  const w = size, h = size / r.ratio;
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}><Image source={r.art} style={{ width: w, height: h }} resizeMode="contain" /></View>;
}

const ENTER = 1500, HOLD = 2600, EXIT = 1100;
const seeded = (n: number, k: number) => ((Math.sin(n * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;

export default function RideShow({ event, onDone }: { event: Row; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const ride = RIDES[event.entryGift];
  const artW = Math.min(width * (ride.theme === 'road' ? 1.02 : .96), 560);
  const artH = artW / ride.ratio;
  const fade = useRef(new Animated.Value(0)).current;
  const path = useRef(new Animated.Value(0)).current; // 0 offscreen in, 1 centre, 2 offscreen out
  const bob = useRef(new Animated.Value(0)).current;
  const loop = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const plaque = useRef(new Animated.Value(0)).current;
  const bits = useMemo(() => Array.from({ length: 22 }, (_, i) => ({ x: seeded(i, 1), y: seeded(i, 2), s: seeded(i, 3), p: seeded(i, 4) })), []);

  useEffect(() => {
    const loops = [
      Animated.loop(Animated.sequence([Animated.timing(bob, { toValue: 1, duration: ride.theme === 'road' ? 140 : 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: native }), Animated.timing(bob, { toValue: 0, duration: ride.theme === 'road' ? 140 : 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: native })])),
      Animated.loop(Animated.timing(loop, { toValue: 1, duration: ride.theme === 'road' ? 600 : 2400, easing: Easing.linear, useNativeDriver: native })),
    ];
    loops.forEach(l => l.start());
    Animated.sequence([
      Animated.timing(fade, { toValue: 1, duration: 300, useNativeDriver: native }),
      Animated.parallel([
        Animated.timing(path, { toValue: 1, duration: ENTER, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
        Animated.sequence([Animated.delay(ENTER - 250), Animated.timing(flash, { toValue: 1, duration: 160, useNativeDriver: native }), Animated.timing(flash, { toValue: 0, duration: 520, useNativeDriver: native })]),
        Animated.sequence([Animated.delay(ENTER - 300), Animated.spring(plaque, { toValue: 1, friction: 7, useNativeDriver: native })]),
      ]),
      Animated.delay(HOLD),
      Animated.parallel([
        Animated.timing(path, { toValue: 2, duration: EXIT, easing: Easing.in(Easing.cubic), useNativeDriver: native }),
        Animated.sequence([Animated.delay(EXIT - 450), Animated.timing(fade, { toValue: 0, duration: 450, useNativeDriver: native })]),
      ]),
    ]).start(() => onDone());
    const guard = setTimeout(onDone, 300 + ENTER + HOLD + EXIT + 1500);
    return () => { loops.forEach(l => l.stop()); clearTimeout(guard); };
  }, []);

  // The ride travels the way it faces: in from behind it, out ahead of it.
  const dir = ride.faces === 'left' ? -1 : 1;
  const off = width * .5 + artW * .7;
  const translateX = path.interpolate({ inputRange: [0, 1, 2], outputRange: [-dir * off, 0, dir * off] });
  // Depth: it comes from far (small, high) for the flyers, or straight along the road for the car.
  const depth = ride.theme === 'road' ? path.interpolate({ inputRange: [0, 1, 2], outputRange: [.9, 1, 1.08] }) : path.interpolate({ inputRange: [0, 1, 2], outputRange: [.45, 1, 1.25] });
  const lift = ride.theme === 'road' ? path.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 0, 0] }) : path.interpolate({ inputRange: [0, 1, 2], outputRange: [-height * .18, 0, -height * .22] });
  const bobY = bob.interpolate({ inputRange: [0, 1], outputRange: ride.theme === 'road' ? [0, -1.5] : [0, -14] });
  // A slight 3D bank into the turn and back out.
  const bank = path.interpolate({ inputRange: [0, .8, 1, 1.3, 2], outputRange: [`${dir * 14}deg`, `${dir * 3}deg`, '0deg', `${-dir * 4}deg`, `${-dir * 16}deg`] });
  const tilt = ride.theme === 'road' ? path.interpolate({ inputRange: [0, .9, 1, 1.12, 2], outputRange: ['0deg', '0deg', `${dir * -2.5}deg`, '0deg', `${dir * 3}deg`] }) : bob.interpolate({ inputRange: [0, 1], outputRange: [`${dir * -1.5}deg`, `${dir * 1.5}deg`] });
  const moving = path.interpolate({ inputRange: [0, .85, 1, 1.15, 2], outputRange: [1, .6, 0, .4, 1] });
  const spin = loop.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const groundY = height * .5 + artH * .42;
  const name = event.entryGiftName || ride.label;

  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, st.wrap, { opacity: fade }]}>
    <LinearGradient colors={ride.bg} style={StyleSheet.absoluteFill} />

    {/* World behind the ride */}
    {ride.theme === 'sky' && <>
      <Animated.View style={[st.rays, { left: width / 2 - height * .7, top: height * .5 - height * .7, width: height * 1.4, height: height * 1.4, transform: [{ rotate: spin }] }]}>
        {Array.from({ length: 14 }, (_, i) => <View key={i} style={[st.rayHolder, { transform: [{ rotate: `${i * (360 / 14)}deg` }] }]}><LinearGradient colors={['#FFE7A800', '#FFE3A055', '#FFE7A800']} style={{ width: 34, height: height * .7, borderRadius: 17 }} /></View>)}
      </Animated.View>
      {Array.from({ length: 7 }, (_, i) => { const r = 200 - i * 24; return <View key={i} style={[st.glow, { left: width / 2 - r, top: height * .45 - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: '#FFD56A12' }]} />; })}
      {bits.slice(0, 7).map((b, i) => <Cloud key={i} x={b.x * width - 80} y={height * (.58 + b.y * .3)} s={.8 + b.s * .9} drift={loop} far={i % 2 === 0} />)}
    </>}
    {ride.theme === 'fire' && <>
      {Array.from({ length: 9 }, (_, i) => { const r = 230 - i * 24; return <View key={i} style={[st.glow, { left: width / 2 - r, top: height * .5 - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: i < 5 ? '#FF4A1410' : '#FFA04012' }]} />; })}
      {bits.map((b, i) => <Ember key={i} x={b.x * width} y={height * (.2 + b.y * .8)} size={3 + b.s * 6} phase={b.p} t={loop} />)}
    </>}
    {ride.theme === 'road' && <>
      <LinearGradient colors={['#00000000', '#F5C45118', '#00000000']} style={{ position: 'absolute', left: 0, right: 0, top: groundY - 140, height: 160 }} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: groundY, height: 2, backgroundColor: '#F5C45166' }} />
      <LinearGradient colors={['#1B2231', '#05060A']} style={{ position: 'absolute', left: 0, right: 0, top: groundY + 2, bottom: 0 }} />
      {bits.map((b, i) => <Streak key={i} y={height * (.18 + b.y * .62)} len={60 + b.s * 160} phase={b.p} t={loop} width={width} dir={dir} />)}
    </>}

    {/* Reflection on the floor (road) or soft shadow (flyers) */}
    {ride.theme === 'road'
      ? <Animated.View style={{ position: 'absolute', left: width / 2 - artW / 2, top: groundY - artH * .06, width: artW, height: artH, opacity: .22, transform: [{ translateX }, { scaleY: -1 }, { scale: depth }] }}><Image source={ride.art} style={{ width: artW, height: artH }} resizeMode="contain" /></Animated.View>
      : null}

    {/* The ride */}
    <Animated.View style={{ position: 'absolute', left: width / 2 - artW / 2, top: height * .5 - artH / 2, width: artW, height: artH, transform: [{ translateX }, { translateY: lift }, { translateY: bobY }, { perspective: 1000 }, { rotateY: bank }, { rotate: tilt }, { scale: depth }] }}>
      <Image source={ride.art} style={{ width: artW, height: artH }} resizeMode="contain" />
      {ride.theme === 'fire' && <Animated.View style={[st.breath, { left: artW * .88, top: artH * .1, opacity: path.interpolate({ inputRange: [0, .9, 1, 1.3, 2], outputRange: [0, 0, 1, 0, 0] }), transform: [{ scaleX: bob.interpolate({ inputRange: [0, 1], outputRange: [.85, 1.15] }) }] }]}><LinearGradient colors={['#FFF3B0', '#FF9A2E', '#FF3D1A00']} start={{ x: 0, y: .5 }} end={{ x: 1, y: .5 }} style={{ flex: 1, borderRadius: 60 }} /></Animated.View>}
      {/* Motion blur ghost while moving */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: moving.interpolate({ inputRange: [0, 1], outputRange: [0, .28] }), transform: [{ translateX: -dir * 26 }] }]}><Image source={ride.art} style={{ width: artW, height: artH }} resizeMode="contain" /></Animated.View>
    </Animated.View>

    {/* Arrival flash */}
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: ride.accent, opacity: flash.interpolate({ inputRange: [0, 1], outputRange: [0, .22] }) }]} />
    {ride.theme !== 'road' && bits.slice(0, 14).map((b, i) => <Animated.Text key={`s${i}`} style={[st.star, { color: ride.accent, left: b.x * width, top: b.y * height * .6 + 30, fontSize: 9 + b.s * 12, opacity: loop.interpolate({ inputRange: [0, b.p * .7, b.p * .7 + .15, 1], outputRange: [.1, .1, 1, .1] }) }]}>✦</Animated.Text>)}

    <Animated.View style={[st.plaqueWrap, { bottom: height * .12, opacity: plaque, transform: [{ translateY: plaque.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }] }]}>
      <LinearGradient colors={['#FFF0C2', '#E2B04F', '#A9741F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.plaque}>
        <Photo uri={event.user?.photo} name={event.user?.name} size={44} ring ringColors={['#FFFFFF', '#FFE08A']} />
        <View style={{ flexShrink: 1 }}><Text numberOfLines={1} style={st.who}>{event.user?.name || 'Someone'}</Text><Text numberOfLines={1} style={st.what}>arrived on {name}</Text></View>
        <MaterialCommunityIcons name={ride.theme === 'road' ? 'car-sports' : ride.theme === 'fire' ? 'fire' : 'crown'} size={24} color="#5A3A08" />
      </LinearGradient>
    </Animated.View>
  </Animated.View>;
}

function Cloud({ x, y, s, drift, far }: { x: number; y: number; s: number; drift: Animated.Value; far: boolean }) {
  const tx = drift.interpolate({ inputRange: [0, 1], outputRange: [0, far ? -18 : -40] });
  return <Animated.View style={{ position: 'absolute', left: x, top: y, opacity: far ? .35 : .6, transform: [{ translateX: tx }, { scale: s }] }}>
    <View style={[st.puff, { width: 120, height: 46, left: 0, top: 18 }]} />
    <View style={[st.puff, { width: 70, height: 60, left: 18, top: 0 }]} />
    <View style={[st.puff, { width: 60, height: 50, left: 58, top: 6 }]} />
  </Animated.View>;
}

function Ember({ x, y, size, phase, t }: { x: number; y: number; size: number; phase: number; t: Animated.Value }) {
  const ty = t.interpolate({ inputRange: [0, 1 - phase, 1 - phase + .0001, 1], outputRange: [-phase * 160, -160, 0, -phase * 160] });
  return <Animated.View style={{ position: 'absolute', left: x, top: y, width: size, height: size, borderRadius: size, backgroundColor: phase > .5 ? '#FFB347' : '#FF6A2A', opacity: .85, transform: [{ translateY: ty }] }} />;
}

function Streak({ y, len, phase, t, width, dir }: { y: number; len: number; phase: number; t: Animated.Value; width: number; dir: number }) {
  const a = dir < 0 ? width + len : -len, b = dir < 0 ? -len : width + len;
  const tx = t.interpolate({ inputRange: [0, 1 - phase, 1 - phase + .0001, 1], outputRange: [a + (b - a) * phase, b, a, a + (b - a) * phase] });
  return <Animated.View style={{ position: 'absolute', left: 0, top: y, width: len, height: 2, borderRadius: 1, backgroundColor: '#F5D27A', opacity: .4, transform: [{ translateX: tx }] }} />;
}

const st = StyleSheet.create({
  wrap: { zIndex: 50, elevation: 50, overflow: 'hidden' },
  rays: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  rayHolder: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: 340, height: 340, borderRadius: 170 },
  puff: { position: 'absolute', backgroundColor: '#FFF6E6', borderRadius: 60 },
  breath: { position: 'absolute', width: 150, height: 54 },
  star: { position: 'absolute' },
  plaqueWrap: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  plaque: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 6, paddingRight: 16, paddingVertical: 6, borderRadius: 40, borderWidth: 1.5, borderColor: '#FFF6DA' },
  who: { color: '#3A2304', fontSize: 16, fontWeight: '900' },
  what: { color: '#5A3A08', fontSize: 13, fontWeight: '700' },
});
