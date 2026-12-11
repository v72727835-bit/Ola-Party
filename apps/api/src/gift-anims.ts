// Which animation file each gift plays. Kept apart from gift-files.ts so gifts.ts can attach it to every catalog entry.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

type Row = Record<string, any>;
export type AnimType = 'lottie' | 'webp' | 'mp4-alpha';
/** What the app needs to fetch and play one gift's animation. `url` is relative to the API host. */
export type GiftAnim = { type: AnimType; url: string; version: string; size: number; fullScreen: boolean };

const here = dirname(fileURLToPath(import.meta.url));
export const BUILTIN_DIR = resolve(here, '../gift-cdn/builtin');
export const TYPES: Record<AnimType, { ext: string; mime: string }> = {
  lottie: { ext: 'json', mime: 'application/json' },
  webp: { ext: 'webp', mime: 'image/webp' },
  'mp4-alpha': { ext: 'mp4', mime: 'video/mp4' },
};

/** Built-in animations, read once at start. Version = content hash, so a changed file gets a new URL and every phone re-downloads it. */
function loadBuiltin() {
  const anims: Record<string, { small?: GiftAnim; big?: GiftAnim }> = {};
  const indexPath = join(BUILTIN_DIR, 'index.json');
  if (!existsSync(indexPath)) return anims;
  const index: Record<string, Record<string, string>> = JSON.parse(readFileSync(indexPath, 'utf8'));
  const hashes = new Map<string, string>();
  const make = (type: AnimType, file: string, fullScreen: boolean): GiftAnim | undefined => {
    const full = join(BUILTIN_DIR, file); if (!existsSync(full)) return undefined;
    let version = hashes.get(file);
    if (!version) { version = createHash('sha1').update(readFileSync(full)).digest('hex').slice(0, 12); hashes.set(file, version); }
    return { type, url: `/api/gift-files/builtin/${file}?v=${version}`, version, size: statSync(full).size, fullScreen };
  };
  // Lottie is preferred over WebP for the panel/flight animation; MP4 is the full-screen show.
  for (const [id, file] of Object.entries(index.webp || {})) (anims[id] ??= {}).small = make('webp', file, false);
  for (const [id, file] of Object.entries(index.lottie || {})) (anims[id] ??= {}).small = make('lottie', file, false) || anims[id].small;
  for (const [id, file] of Object.entries(index.mp4 || {})) (anims[id] ??= {}).big = make('mp4-alpha', file, true);
  return anims;
}

let builtinCache: ReturnType<typeof loadBuiltin> | null = null;
const builtin = () => builtinCache ??= loadBuiltin();

/** `anim` plays in the panel, flights and combos; `bigAnim` is the full-screen show. An admin upload replaces the built-in file. */
export function giftAnims(state: Row, id: string): { anim?: GiftAnim; bigAnim?: GiftAnim } {
  const up: Row | undefined = state.giftEffects?.[id];
  const uploaded: GiftAnim | undefined = up ? { type: up.type, url: `/api/gift-files/u/${up.fileId}?v=${up.version}`, version: up.version, size: up.size, fullScreen: up.fullScreen } : undefined;
  const b = builtin()[id] || {};
  return { anim: uploaded && !uploaded.fullScreen ? uploaded : b.small, bigAnim: uploaded && uploaded.fullScreen ? uploaded : b.big };
}
