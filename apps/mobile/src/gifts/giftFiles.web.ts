// Web build: the browser's HTTP cache does the caching (gift file URLs carry a version and are served as immutable).
import { useEffect } from 'react';

type Row = Record<string, any>;
export type GiftAnim = { type: 'lottie' | 'webp' | 'mp4-alpha'; url: string; version: string; size: number; fullScreen: boolean };
const host = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000/api').replace(/\/api\/?$/, '');
export const giftFileUrl = (a: GiftAnim) => /^https?:/.test(a.url) ? a.url : host + a.url;
export const localGiftFile = (a?: GiftAnim | null) => a?.url ? giftFileUrl(a) : null;
export const fetchGiftFile = async (a?: GiftAnim | null) => localGiftFile(a);
export function useGiftFile(a?: GiftAnim | null) { useEffect(() => {}, [a?.version]); return localGiftFile(a); }
const lottieCache = new Map<string, Row>();
export async function readLottie(uri: string): Promise<Row | null> {
  const hit = lottieCache.get(uri); if (hit) return hit;
  try { const json = await (await fetch(uri)).json(); lottieCache.set(uri, json); return json; } catch { return null; }
}
const warmed = new Set<string>();
/** Warm the browser cache for full-screen videos so the first big gift does not stall. */
export function preloadGiftFiles(gifts: Row[]) {
  for (const g of gifts) { const a: GiftAnim | undefined = g.bigAnim; if (a?.url && !warmed.has(a.version)) { warmed.add(a.version); fetch(giftFileUrl(a)).catch(() => warmed.delete(a.version)); } }
}
