import React from 'react';
import { Image as ExpoImage } from 'expo-image';
import { giftNotoCodepoint } from '../../giftMotion';

// Web preview: the same Noto animation as Google's animated WebP (no Lottie player on web).
export function LottieGift({ id, size, fallback }: { id: string; uri?: string; size: number; fallback?: any }) {
  const cp = giftNotoCodepoint[id];
  return <ExpoImage source={cp ? { uri: `https://fonts.gstatic.com/s/e/notoemoji/latest/${cp}/512.webp` } : fallback} contentFit="contain" style={{ width: size, height: size }} />;
}
