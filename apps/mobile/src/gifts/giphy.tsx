// Web/fallback: the GIPHY SDK is native-only, so GIF gifts are offered in the Android/iOS app.
import React from 'react';
import { Text, View, type ViewStyle } from 'react-native';
export const giphySupported = false;
export const configureGiphy = (_apiKey: string) => false;
export const giphyReady = () => false;
export type PickedGif = { id: string; aspect: number };
export function GifPicker({ style }: { query: string; kind: 'sticker' | 'gif'; onPick: (gif: PickedGif) => void; style?: ViewStyle }) {
  return <View style={[{ alignItems: 'center', justifyContent: 'center', padding: 24 }, style]}><Text style={{ color: '#A298A8', fontSize: 12, textAlign: 'center' }}>GIF gifts are available in the Android app.</Text></View>;
}
export function GifPlayer({ style }: { id: string; style?: ViewStyle }) { return <View style={style} />; }
