// GIPHY SDK (Android/iOS). The key comes from the API at runtime, so it never sits in the public repo.
import React from 'react';
import { View, type ViewStyle } from 'react-native';
import { GiphyContent, GiphyGridView, GiphyMediaType, GiphyMediaView, GiphyRating, GiphySDK, GiphyThemePreset } from '@giphy/react-native-sdk';

let configuredKey = '';
export const giphySupported = true;
export function configureGiphy(apiKey: string) {
  if (!apiKey || apiKey === configuredKey) return !!configuredKey;
  try { GiphySDK.configure({ apiKey }); configuredKey = apiKey; } catch { return false; }
  return true;
}
export const giphyReady = () => !!configuredKey;

export type PickedGif = { id: string; aspect: number };

/** Search or browse GIPHY stickers/GIFs. Shown on its own tab: GIPHY content is never mixed with our gift art. */
export function GifPicker({ query, kind, onPick, style }: { query: string; kind: 'sticker' | 'gif'; onPick: (gif: PickedGif) => void; style?: ViewStyle }) {
  const mediaType = kind === 'sticker' ? GiphyMediaType.Sticker : GiphyMediaType.Gif;
  const content = query.trim() ? GiphyContent.search({ searchQuery: query.trim(), mediaType, rating: GiphyRating.PG })
    : kind === 'sticker' ? GiphyContent.trendingStickers({ rating: GiphyRating.PG }) : GiphyContent.trendingGifs({ rating: GiphyRating.PG });
  return <GiphyGridView content={content} cellPadding={6} spanCount={4} theme={GiphyThemePreset.Dark} style={style}
    onMediaSelect={e => { const m: any = e.nativeEvent.media; if (m?.id) onPick({ id: String(m.id), aspect: Number(m.aspectRatio) || 1 }); }} />;
}

/** Plays one GIPHY GIF/sticker by its id. */
export function GifPlayer({ id, style }: { id: string; style?: ViewStyle }) {
  return <View style={style} pointerEvents="none"><GiphyMediaView media={{ id } as any} autoPlay resizeMode="contain" renditionType="original" style={{ flex: 1 }} /></View>;
}
