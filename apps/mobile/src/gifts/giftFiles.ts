// Gift animations are not inside the app. The API lists each gift's file (anim = panel/flight, bigAnim = full-screen video);
// this module downloads each file once into the cache folder, keyed by its version, and hands back a local file:// URI.
// Same idea as the reference app's "download + preload" gift resources, with our own files and code.
import { useEffect, useState } from 'react';
import { Directory, File, Paths } from 'expo-file-system';

type Row = Record<string, any>;
export type GiftAnim = { type: 'lottie' | 'webp' | 'mp4-alpha'; url: string; version: string; size: number; fullScreen: boolean };

const host = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000/api').replace(/\/api\/?$/, '');
export const giftFileUrl = (a: GiftAnim) => /^https?:/.test(a.url) ? a.url : host + a.url;
const EXT = { lottie: 'json', webp: 'webp', 'mp4-alpha': 'mp4' } as const;

let dir: Directory | null = null;
const folder = () => { if (!dir) { dir = new Directory(Paths.cache, 'gift-files'); if (!dir.exists) dir.create({ intermediates: true, idempotent: true }); } return dir; };
const target = (a: GiftAnim) => new File(folder(), `${a.version}.${EXT[a.type]}`);

const ready = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
const failedAt = new Map<string, number>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach(l => l());

/** Local URI if the file is already on the phone (from this run or an earlier one), without downloading. */
export function localGiftFile(a?: GiftAnim | null): string | null {
  if (!a?.version) return null;
  const hit = ready.get(a.version); if (hit) return hit;
  try { const f = target(a); if (f.exists) { ready.set(a.version, f.uri); return f.uri; } } catch { /* cache folder unavailable */ }
  return null;
}

/** Downloads once; concurrent callers share the same download. A failed file is retried after a minute. */
export function fetchGiftFile(a?: GiftAnim | null): Promise<string | null> {
  if (!a?.version) return Promise.resolve(null);
  const local = localGiftFile(a); if (local) return Promise.resolve(local);
  if (Date.now() - (failedAt.get(a.version) || 0) < 60000) return Promise.resolve(null);
  let job = inflight.get(a.version);
  if (!job) {
    job = (async () => {
      const part = new File(folder(), `${a.version}.part`);
      try {
        if (part.exists) part.delete();
        await File.downloadFileAsync(giftFileUrl(a), part, { idempotent: true });
        const final = target(a); if (final.exists) final.delete();
        part.moveSync(final);
        ready.set(a.version, final.uri); changed(); return final.uri;
      } catch { failedAt.set(a.version, Date.now()); try { if (part.exists) part.delete(); } catch { /* ignore */ } return null; }
      finally { inflight.delete(a.version); }
    })();
    inflight.set(a.version, job);
  }
  return job;
}

/** Hook: the local URI once the file is cached (starts the download if needed). */
export function useGiftFile(a?: GiftAnim | null): string | null {
  const [uri, setUri] = useState(() => localGiftFile(a));
  useEffect(() => {
    if (!a) { setUri(null); return; }
    const now = localGiftFile(a); setUri(now);
    if (now) return;
    let live = true;
    const update = () => { const u = localGiftFile(a); if (u && live) setUri(u); };
    listeners.add(update); void fetchGiftFile(a).then(update);
    return () => { live = false; listeners.delete(update); };
  }, [a?.version]);
  return uri;
}

const lottieCache = new Map<string, Row>();
/** Parsed Lottie JSON for a cached file (Lottie on Android cannot load file:// URLs reliably, so we pass the object). */
export async function readLottie(uri: string): Promise<Row | null> {
  const hit = lottieCache.get(uri); if (hit) return hit;
  try {
    const json = JSON.parse(await new File(uri).text());
    if (lottieCache.size > 40) lottieCache.delete(lottieCache.keys().next().value as string);
    lottieCache.set(uri, json); return json;
  } catch { return null; }
}

/**
 * Background download of the catalog's files so gifts play instantly: full-screen videos first (they are the ones people
 * notice when missing), then panel animations, two at a time. Called whenever the catalog is loaded.
 */
const queued = new Set<string>();
export function preloadGiftFiles(gifts: Row[]) {
  const list: GiftAnim[] = [];
  // Full-screen videos are skipped while the native video player is off (see AlphaVideo.native.tsx).
  for (const g of gifts) for (const a of [g.anim]) if (a?.version && !queued.has(a.version) && !localGiftFile(a)) { queued.add(a.version); list.push(a); }
  list.sort((x, y) => Number(y.fullScreen) - Number(x.fullScreen) || x.size - y.size);
  let next = 0;
  const worker = async () => { while (next < list.length) await fetchGiftFile(list[next++]); };
  void Promise.all([worker(), worker()]).then(() => { for (const a of list) if (!localGiftFile(a)) queued.delete(a.version); });
}
