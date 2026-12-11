import React, { useEffect, useState } from 'react';
import { Image as ExpoImage } from 'expo-image';
import LottieView from 'lottie-react-native';
import { readLottie } from './giftFiles';

// A downloaded Lottie animation (Google Noto Animated Emoji, CC BY 4.0, or an admin upload), played on Android/iOS.
export function LottieGift({ uri, size, fallback }: { id: string; uri: string; size: number; fallback?: any }) {
  const [json, setJson] = useState<Record<string, any> | null>(null);
  useEffect(() => { let live = true; readLottie(uri).then(j => { if (live) setJson(j); }); return () => { live = false; }; }, [uri]);
  if (!json) return fallback ? <ExpoImage source={fallback} contentFit="contain" style={{ width: size, height: size }} /> : null;
  return <LottieView source={json as any} autoPlay loop style={{ width: size, height: size }} />;
}
