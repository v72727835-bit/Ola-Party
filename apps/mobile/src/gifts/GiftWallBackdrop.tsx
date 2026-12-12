// Moving golden palace behind the Gift Wall: slow camera drift, turning light rays, a breathing glow and
// rising sparkles. Built only from views and gradients so it needs no image files and no extra libraries.
// Every animation runs on the native thread on phones and stops when the person asks for reduced motion.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const native = Platform.OS !== 'web';

/** Loops 0 → 1 → 0 forever (or 0 → 1 with restart when `pingPong` is false). */
function useLoop(duration: number, run: boolean, pingPong = true, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!run) { v.setValue(0); return; }
    const ease = Easing.inOut(Easing.sin);
    const anim = pingPong
      ? Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration, easing: ease, useNativeDriver: native }), Animated.timing(v, { toValue: 0, duration, easing: ease, useNativeDriver: native })]))
      : Animated.loop(Animated.sequence([Animated.delay(delay), Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: native }), Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: native })]));
    anim.start();
    return () => anim.stop();
  }, [run, duration, pingPong, delay]);
  return v;
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub.remove();
  }, []);
  return reduced;
}

function Sparkle({ x, size, duration, delay, height, run }: { x: number; size: number; duration: number; delay: number; height: number; run: boolean }) {
  const t = useLoop(duration, run, false, delay);
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [height * .95, height * .2] });
  const translateX = t.interpolate({ inputRange: [0, .5, 1], outputRange: [0, size * 3, -size * 2] });
  const opacity = t.interpolate({ inputRange: [0, .15, .7, 1], outputRange: [0, 1, .8, 0] });
  const scale = t.interpolate({ inputRange: [0, .5, 1], outputRange: [.6, 1.2, .5] });
  return <Animated.View style={{ position: 'absolute', left: x, top: 0, width: size, height: size, borderRadius: size / 2, backgroundColor: '#FFE3A1', shadowColor: '#FFC85A', shadowOpacity: .9, shadowRadius: 6, opacity, transform: [{ translateY }, { translateX }, { scale }] }} />;
}

export default function GiftWallBackdrop() {
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const run = !reduced;
  const drift = useLoop(9000, run);
  const rays = useLoop(14000, run);
  const glow = useLoop(3200, run);

  const sparkles = useMemo(() => Array.from({ length: 16 }, (_, i) => ({
    x: ((i * 61) % 100) / 100 * width, size: 2 + (i % 3) * 1.5, duration: 6000 + (i * 733) % 5000, delay: (i * 419) % 4000,
  })), [width]);

  const camera = {
    transform: [
      { scale: drift.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1.12] }) },
      { translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) },
    ],
  };
  const raySpin = { opacity: rays.interpolate({ inputRange: [0, .5, 1], outputRange: [.55, .9, .55] }), transform: [{ rotate: rays.interpolate({ inputRange: [0, 1], outputRange: ['-7deg', '7deg'] }) }] };
  const breathe = { opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [.55, 1] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [.92, 1.08] }) }] };
  const pillarW = Math.max(26, width * .075);
  const rayLen = height * .75;

  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <LinearGradient colors={['#5B3414', '#3A210E', '#24150B']} locations={[0, .45, 1]} style={StyleSheet.absoluteFill} />
    {/* The palace: arch, columns and steps, drifting slowly like a camera move. */}
    <Animated.View style={[StyleSheet.absoluteFill, camera]}>
      <View style={[st.arch, { width: width * .9, height: width * .9, borderRadius: width * .45, left: width * .05, top: -width * .35 }]} />
      <View style={[st.arch, { width: width * .6, height: width * .6, borderRadius: width * .3, left: width * .2, top: -width * .12, borderColor: '#FFD9942E' }]} />
      {[.02, .17, .73, .88].map((p, i) => <LinearGradient key={p} colors={['#FFDFA022', '#C9873D2A', '#00000000']} style={[st.pillar, { left: width * p, width: pillarW, height: height * (i === 0 || i === 3 ? .62 : .5), top: height * (i === 0 || i === 3 ? .02 : .08) }]}>
        <View style={[st.capital, { width: pillarW + 10, left: -5 }]} />
        {[.25, .5, .75].map(f => <View key={f} style={[st.flute, { left: pillarW * f }]} />)}
      </LinearGradient>)}
      {Array.from({ length: 6 }, (_, i) => <View key={i} style={[st.step, { top: height * (.4 + i * .035), left: width * (.28 - i * .04), right: width * (.28 - i * .04), opacity: .35 - i * .04 }]} />)}
    </Animated.View>
    {/* Light pouring in from the top. */}
    <Animated.View style={[st.rayHub, { left: width / 2, top: -rayLen * .08 }, raySpin]}>
      {[-44, -30, -17, -6, 6, 17, 30, 44].map((deg, i) => <View key={deg} style={[st.rayArm, { height: rayLen, transform: [{ rotate: `${deg}deg` }] }]}>
        <LinearGradient colors={['#FFE7B270', '#FFC86A22', '#00000000']} style={{ width: i % 2 ? 26 : 44, height: rayLen, borderRadius: 30 }} />
      </View>)}
    </Animated.View>
    <Animated.View style={[st.glow, { width: width * .9, height: width * .9, borderRadius: width * .45, left: width * .05, top: -width * .42 }, breathe]} />
    <Animated.View style={[st.glow, { width: width * .45, height: width * .45, borderRadius: width * .225, left: width * .275, top: -width * .12, backgroundColor: '#FFE9B844' }, breathe]} />
    {sparkles.map((p, i) => <Sparkle key={i} {...p} height={height} run={run} />)}
    {/* Darken the lower half so the gift grid stays easy to read. */}
    <LinearGradient colors={['#00000000', '#1E1108B3', '#1A0F07F2']} locations={[0, .55, 1]} style={[StyleSheet.absoluteFill, { top: height * .35 }]} />
  </View>;
}

/** A slanted streak of light that sweeps across its parent every few seconds. */
export function Shimmer({ width, height }: { width: number; height: number }) {
  const reduced = useReducedMotion();
  const t = useLoop(2600, !reduced && width > 0, false, 1800);
  if (reduced || !width) return null;
  const translateX = t.interpolate({ inputRange: [0, 1], outputRange: [-width * .4, width * 1.2] });
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -height, bottom: -height, width: width * .22, transform: [{ translateX }, { rotate: '20deg' }] }}>
    <LinearGradient start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} colors={['#FFFFFF00', '#FFF1CC40', '#FFFFFF00']} style={{ flex: 1 }} />
  </Animated.View>;
}

const st = StyleSheet.create({
  arch: { position: 'absolute', borderWidth: 2, borderColor: '#FFD9941F' },
  pillar: { position: 'absolute', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  capital: { position: 'absolute', top: 0, height: 8, borderRadius: 3, backgroundColor: '#FFDFA02E' },
  flute: { position: 'absolute', top: 10, bottom: 0, width: 1, backgroundColor: '#00000022' },
  step: { position: 'absolute', height: 2, backgroundColor: '#FFD18A', borderRadius: 1 },
  rayHub: { position: 'absolute', width: 0, height: 0, alignItems: 'center' },
  rayArm: { position: 'absolute', top: 0, width: 0, alignItems: 'center', transformOrigin: 'top' } as any,
  glow: { position: 'absolute', backgroundColor: '#FFC35A3A' },
});
