// 3D emoji pack UI: a picker grid, big emoji in chat bubbles, and the emoji that pops over a seat.
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { emojiByChar, emojiById, emojiPack, type PackEmoji } from '../../emojiPack';

const native = Platform.OS !== 'web';

export function EmojiGrid({ onPick, onLongPick, size = 44, columns = 6, maxHeight = 260 }: { onPick: (e: PackEmoji) => void; onLongPick?: (e: PackEmoji) => void; size?: number; columns?: number; maxHeight?: number }) {
  return <ScrollView style={{ maxHeight }} contentContainerStyle={st.grid}>
    {emojiPack.map(e => <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={e.id.replace(/-/g, ' ')} onPress={() => onPick(e)} onLongPress={onLongPick ? () => onLongPick(e) : undefined} style={({ pressed }) => [{ width: `${100 / columns}%` as any, alignItems: 'center', paddingVertical: 6 }, pressed && { transform: [{ scale: .88 }] }]}>
      <Image source={e.src} style={{ width: size, height: size }} contentFit="contain" />
    </Pressable>)}
  </ScrollView>;
}

/** When a message is only pack emoji (up to 3), returns them so the chat can show them big. */
export function packOnly(text: string): PackEmoji[] | null {
  const parts = Array.from((text || '').trim().replace(/️/g, '').matchAll(/\p{Extended_Pictographic}/gu)).map(m => m[0]);
  if (!parts.length || parts.length > 3) return null;
  const clean = (text || '').trim().replace(/️/g, '').replace(/\s/g, '');
  if (parts.join('') !== clean) return null;
  const list = parts.map(p => emojiByChar[p] || emojiByChar[p + '️']);
  return list.every(Boolean) ? list as PackEmoji[] : null;
}
export function BigEmoji({ list, size = 56 }: { list: PackEmoji[]; size?: number }) {
  return <View style={{ flexDirection: 'row', gap: 2 }}>{list.map((e, i) => <Image key={i} source={e.src} style={{ width: size, height: size }} contentFit="contain" />)}</View>;
}

/** The emoji that pops up over a seat for a few seconds. */
export function SeatEmoji({ id, size }: { id: string; size: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    a.setValue(0);
    Animated.sequence([Animated.spring(a, { toValue: 1, friction: 4, tension: 90, useNativeDriver: native }), Animated.delay(2200), Animated.timing(a, { toValue: 2, duration: 350, easing: Easing.in(Easing.quad), useNativeDriver: native })]).start();
  }, [id]);
  const e = emojiById[id]; if (!e) return null;
  return <Animated.View pointerEvents="none" style={[st.seat, { width: size, height: size, opacity: a.interpolate({ inputRange: [0, .3, 1.6, 2], outputRange: [0, 1, 1, 0] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1, 2], outputRange: [.3, 1, 1.25] }) }, { translateY: a.interpolate({ inputRange: [0, 1, 2], outputRange: [10, 0, -14] }) }] }]}>
    <Image source={e.src} style={{ width: size, height: size }} contentFit="contain" />
  </Animated.View>;
}

const st = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  seat: { position: 'absolute', zIndex: 5, alignSelf: 'center', top: 0 },
});
export const emojiHint = (seated: boolean) => seated ? 'Tap an emoji to show it on your seat' : 'Tap an emoji to send it in chat';
