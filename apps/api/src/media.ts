import express from 'express';
import { z } from 'zod';
import type { GiftFileStore } from './gift-files.js';
type Row = Record<string, any>;

/** Raw upload body for /api/media (photos, videos and songs). Mounted before the JSON parser. */
export const mediaUploadParser = express.raw({ type: () => true, limit: 32 * 1024 * 1024 });

const KINDS = {
  image: { max: 6 * 1024 * 1024, mimes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] },
  video: { max: 30 * 1024 * 1024, mimes: ['video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp'] },
  audio: { max: 20 * 1024 * 1024, mimes: ['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/aac', 'audio/x-m4a', 'audio/m4a', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm', 'audio/3gpp', 'audio/amr'] },
} as const;
export type MediaKind = keyof typeof KINDS;

/** Checks the first bytes so a file is what it says it is (no HTML or scripts served from our domain). */
function sniff(kind: MediaKind, b: Buffer): boolean {
  const hex = b.subarray(0, 12).toString('hex'); const ascii = b.subarray(0, 12).toString('latin1');
  if (kind === 'image') return hex.startsWith('ffd8ff') || hex.startsWith('89504e47') || ascii.startsWith('GIF8') || (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP');
  if (kind === 'video') return ascii.slice(4, 8) === 'ftyp' || hex.startsWith('1a45dfa3');
  return ascii.startsWith('ID3') || hex.startsWith('fff') || ascii.slice(4, 8) === 'ftyp' || (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WAVE') || ascii.startsWith('OggS') || hex.startsWith('1a45dfa3') || ascii.startsWith('#!AMR');
}

export function registerMedia(ctx: Row) {
  const { app, route, state, save, uid, now, fail, files } = ctx as Row & { files: GiftFileStore };
  state.media ??= [];
  route('post', '/media', async (req: any, u: Row) => {
    const q = z.object({ kind: z.enum(['image', 'video', 'audio']), mime: z.string().max(80), name: z.string().max(120).optional() }).parse(req.query);
    const kind = q.kind as MediaKind; const rule = KINDS[kind]; const mime = q.mime.toLowerCase();
    if (!(rule.mimes as readonly string[]).includes(mime)) fail(415, 'UNSUPPORTED', `This ${kind} type is not supported`);
    const data: Buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!data.length) fail(400, 'EMPTY', 'The file is empty');
    if (data.length > rule.max) fail(413, 'TOO_LARGE', `Files up to ${Math.round(rule.max / 1048576)} MB please`);
    if (!sniff(kind, data)) fail(415, 'UNSUPPORTED', `That doesn’t look like a ${kind} file`);
    const recent = state.media.filter((m: Row) => m.ownerId === u.id && Date.now() - Date.parse(m.createdAt) < 3600000);
    if (recent.length >= 60) fail(429, 'TOO_MANY', 'Upload limit reached for now. Try again later.');
    const id = 'm-' + uid();
    await files.put(id, data, mime);
    const m = { id, ownerId: u.id, kind, mime, size: data.length, name: (q.name || '').replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 80), createdAt: now() };
    state.media.push(m); save();
    return { ...m, url: `/api/media/${id}` };
  });
  app.get('/api/media/:id', async (req: any, res: any, next: any) => {
    try {
      const m = (state.media as Row[]).find(x => x.id === String(req.params.id)); if (!m) return res.status(404).end();
      const stream = await files.open(m.id); if (!stream) return res.status(404).end();
      res.set({ 'Content-Type': m.mime, 'Content-Length': String(m.size), 'Cache-Control': 'public, max-age=31536000, immutable', 'Cross-Origin-Resource-Policy': 'cross-origin', 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' });
      stream.on('error', next).pipe(res);
    } catch (e) { next(e); }
  });
}

/** Media a user owns and may attach to a post or play in a room. */
export const ownedMedia = (state: Row, u: Row, id: string, kind?: MediaKind) => (state.media as Row[] || []).find(m => m.id === id && m.ownerId === u.id && (!kind || m.kind === kind));
