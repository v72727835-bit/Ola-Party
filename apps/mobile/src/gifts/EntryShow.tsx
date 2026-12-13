// Full-screen luxury entrance: the user's entry gift flies in and spins in 3D over golden light rays, with a gold
// name plaque, then fades away. Used in rooms (room:entrance with entryGift) and as a preview on the Entry Gift page.
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { GiftArtwork, giftMetadata } from '../../GiftDrawer';
import { Photo } from '../components/ui';
import RideShow, { isRide } from './RideShow';

type Row = Record<string, any>;
const native = Platform.OS !== 'web';
const DURATION = 5200;

export default function EntryShow({ event, onDone, stage }: { event: Row; onDone: () => void; stage?: { top: number; height: number } }) {
  if (isRide(event.entryGift)) return <RideShow event={event} onDone={onDone} stage={stage} />;
  return <GiftEntryShow event={event} onDone={onDone} />;
}

function GiftEntryShow({ event, onDone }: { event: Row; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * .62, 260);
  const fade = useRef(new Animated.Value(0)).current;
  const fly = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const rays = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const twinkle = useRef(new Animated.Value(0)).current;
  const plaque = useRef(new Animated.Value(0)).current;
  const stars = useMemo(() => Array.from({ length: 16 }, (_, i) => ({ x: (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1, y: (Math.sin(i * 78.233) * 12345.678 % 1 + 1) % 1, s: 10 + (i % 4) * 5, p: (i % 5) / 5 })), []);
  const name = event.entryGiftName || giftMetadata(event.entryGift)?.name || 'a royal entrance';

  useEffect(() => {
    const loops = [
      Animated.loop(Animated.timing(rays, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: native })),
      Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: native }), Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: native })])),
      Animated.loop(Animated.timing(twinkle, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: native })),
    ];
    loops.forEach(l => l.start());
    Animated.sequence([
      Animated.timing(fade, { toValue: 1, duration: 350, useNativeDriver: native }),
      Animated.parallel([
        Animated.spring(fly, { toValue: 1, friction: 6, tension: 40, useNativeDriver: native }),
        Animated.timing(spin, { toValue: 1, duration: 1500, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
        Animated.sequence([Animated.delay(600), Animated.spring(plaque, { toValue: 1, friction: 7, useNativeDriver: native })]),
      ]),
      Animated.timing(spin, { toValue: 2, duration: 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      Animated.timing(fade, { toValue: 0, duration: 500, useNativeDriver: native }),
    ]).start(() => onDone());
    const guard = setTimeout(onDone, DURATION + 1500);
    return () => { loops.forEach(l => l.stop()); clearTimeout(guard); };
  }, []);

  // spin 0→1: a full 3D turn while flying in; 1→2: a slow luxurious sway.
  const rotateY = spin.interpolate({ inputRange: [0, 1, 1.25, 1.75, 2], outputRange: ['-540deg', '0deg', '22deg', '-22deg', '0deg'] });
  const rotateX = spin.interpolate({ inputRange: [0, 1, 2], outputRange: ['35deg', '8deg', '8deg'] });
  const scale = fly.interpolate({ inputRange: [0, 1], outputRange: [.15, 1] });
  const translateY = fly.interpolate({ inputRange: [0, 1], outputRange: [height * .45, 0] });
  const float = pulse.interpolate({ inputRange: [0, 1], outputRange: [0, -10] });
  const ring = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  const rot = rays.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, st.wrap, { opacity: fade }]}>
    <LinearGradient colors={['#0B0603EE', '#2A1606E6', '#0B0603EE']} style={StyleSheet.absoluteFill} />
    <View style={[st.center, { top: height * .16 }]}>
      <View style={{ width: size * 1.6, height: size * 1.6, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[st.rays, { width: size * 2.6, height: size * 2.6, transform: [{ rotate: rot }] }]}>
        {Array.from({ length: 12 }, (_, i) => <View key={i} style={[st.rayHolder, { transform: [{ rotate: `${i * 30}deg` }] }]}><LinearGradient colors={['#FFE7A800', '#FFD56A66', '#FFE7A800']} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={[st.ray, { height: size * 1.3 }]} /></View>)}
      </Animated.View>
      <Animated.View style={[st.ring, { width: size * 1.25, height: size * 1.25, borderRadius: size, transform: [{ scale: ring }] }]} />
      <Animated.View style={[st.ring, { width: size * 1.55, height: size * 1.55, borderRadius: size, opacity: .35, borderWidth: 1, transform: [{ scale: ring }] }]} />
      <Animated.View style={{ transform: [{ translateY }, { translateY: float }, { perspective: 900 }, { rotateX }, { rotateY }, { scale }] }}>
        <GiftArtwork id={event.entryGift} size={size} prefer3d animated={false} />
      </Animated.View>
      </View>
      <View style={[st.shadow, { width: size * .7 }]} />
    </View>
    {stars.map((p, i) => <Animated.Text key={i} style={[st.star, { left: p.x * width, top: p.y * height * .75 + 40, fontSize: p.s, opacity: twinkle.interpolate({ inputRange: [0, p.p, Math.min(1, p.p + .25), 1], outputRange: [.15, .15, 1, .15] }) }]}>✦</Animated.Text>)}
    <Animated.View style={[st.plaqueWrap, { bottom: height * .16, opacity: plaque, transform: [{ scale: plaque.interpolate({ inputRange: [0, 1], outputRange: [.6, 1] }) }] }]}>
      <LinearGradient colors={['#FFF0C2', '#E2B04F', '#A9741F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.plaque}>
        <Photo uri={event.user?.photo} name={event.user?.name} size={44} ring ringColors={['#FFFFFF', '#FFE08A']} />
        <View style={{ flexShrink: 1 }}><Text numberOfLines={1} style={st.who}>{event.user?.name || 'Someone'}</Text><Text numberOfLines={1} style={st.what}>arrived with {name}</Text></View>
        <MaterialCommunityIcons name="crown" size={24} color="#5A3A08" />
      </LinearGradient>
    </Animated.View>
  </Animated.View>;
}

const st = StyleSheet.create({
  wrap: { zIndex: 50, elevation: 50 },
  center: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  rays: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  rayHolder: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  ray: { width: 26, borderRadius: 13 },
  ring: { position: 'absolute', borderWidth: 2, borderColor: '#F3CF7A' },
  shadow: { height: 18, borderRadius: 40, backgroundColor: '#00000088', marginTop: 4 },
  star: { position: 'absolute', color: '#FFE3A0' },
  plaqueWrap: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  plaque: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 6, paddingRight: 16, paddingVertical: 6, borderRadius: 40, borderWidth: 1.5, borderColor: '#FFF6DA' },
  who: { color: '#3A2304', fontSize: 16, fontWeight: '900' },
  what: { color: '#5A3A08', fontSize: 13, fontWeight: '700' },
});
