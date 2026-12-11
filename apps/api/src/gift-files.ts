// Gift animation files are served by the API (the "gift CDN") instead of living inside the app.
// The app reads each gift's `anim` from /gifts/catalog, downloads the file once, caches it by version and plays it.
// Two sources: built-in files in gift-cdn/builtin (our licensed art, see gift-cdn/CREDITS.md) and files an admin uploads.
import express from 'express';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { join, normalize, sep } from 'node:path';
import { Readable } from 'node:stream';
import { z } from 'zod';
import { GridFSBucket, type Db } from 'mongodb';
import { gifts } from './gifts.js';
import { BUILTIN_DIR, TYPES, giftAnims, type AnimType } from './gift-anims.js';

type Row = Record<string, any>;
/** Upload body parser; app.ts mounts it before the JSON parser. */
export const giftUploadParser = express.raw({ type: () => true, limit: 12 * 1024 * 1024 });

/** Where uploaded gift files are kept: GridFS when MongoDB is configured, a folder otherwise. */
export type GiftFileStore = {
  put: (id: string, data: Buffer, contentType: string) => Promise<void>;
  open: (id: string) => Promise<Readable | null>;
  remove: (id: string) => Promise<void>;
};
export function diskGiftFileStore(dir: string): GiftFileStore {
  const path = (id: string) => join(dir, id.replace(/[^a-zA-Z0-9_-]/g, ''));
  return {
    put: async (id, data) => { mkdirSync(dir, { recursive: true }); writeFileSync(path(id), data); },
    open: async id => existsSync(path(id)) ? createReadStream(path(id)) : null,
    remove: async id => { if (existsSync(path(id))) unlinkSync(path(id)); },
  };
}

/** GridFS bucket, so uploads survive restarts on hosts with no persistent disk (Render). */
export function gridFsGiftFileStore(db: Db): GiftFileStore {
  const bucket = new GridFSBucket(db, { bucketName: 'giftFiles' });
  const find = async (id: string) => (await bucket.find({ filename: id }).toArray())[0];
  return {
    put: (id, data, contentType) => new Promise((ok, bad) => { Readable.from([data]).pipe(bucket.openUploadStream(id, { metadata: { contentType } })).on('finish', () => ok()).on('error', bad); }),
    open: async id => (await find(id)) ? bucket.openDownloadStreamByName(id) : null,
    remove: async id => { const f = await find(id); if (f) await bucket.delete(f._id); },
  };
}

export function registerGiftFiles(ctx: Row) {
  const { app, route, state, save, uid, now, fail, admin, audit, files } = ctx as Row & { files: GiftFileStore };
  state.giftEffects ??= {};
  const animsOf = (id: string) => giftAnims(state, id);

  // Built-in files: immutable (the URL carries the content hash), cacheable by any CDN in front of the API.
  app.get('/api/gift-files/builtin/:kind/:file', (req: any, res: any) => {
    const kind = String(req.params.kind); const file = String(req.params.file);
    if (!['lottie', 'webp', 'mp4'].includes(kind) || !/^[a-zA-Z0-9_.-]+$/.test(file)) return res.status(404).end();
    const full = normalize(join(BUILTIN_DIR, kind, file));
    if (!full.startsWith(BUILTIN_DIR + sep) || !existsSync(full)) return res.status(404).end();
    res.set({ 'Cache-Control': 'public, max-age=31536000, immutable', 'Cross-Origin-Resource-Policy': 'cross-origin', 'Access-Control-Allow-Origin': '*' });
    res.sendFile(full);
  });
  // Uploaded files.
  app.get('/api/gift-files/u/:fileId', async (req: any, res: any, next: any) => {
    try {
      const fileId = String(req.params.fileId);
      const meta = Object.values(state.giftEffects as Record<string, Row>).find(e => e.fileId === fileId);
      if (!meta) return res.status(404).end();
      const stream = await files.open(fileId); if (!stream) return res.status(404).end();
      res.set({ 'Content-Type': TYPES[meta.type as AnimType].mime, 'Content-Length': String(meta.size), 'Cache-Control': 'public, max-age=31536000, immutable', 'Cross-Origin-Resource-Policy': 'cross-origin', 'Access-Control-Allow-Origin': '*' });
      stream.on('error', next).pipe(res);
    } catch (e) { next(e); }
  });

  // Admin upload: raw file body, type and full-screen flag in the query. Example:
  // PUT /api/admin/gifts/rose/effect?type=lottie   (Content-Type: application/octet-stream)
  route('put', '/admin/gifts/:id/effect', async (req: any, u: Row) => {
    admin(u); const id = String(req.params.id);
    if (!gifts.some(g => g.id === id)) fail(404, 'NOT_FOUND', 'Gift not found');
    const q = z.object({ type: z.enum(['lottie', 'webp', 'mp4-alpha']), fullScreen: z.enum(['0', '1', 'true', 'false']).optional() }).parse(req.query);
    const data: Buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!data.length) fail(400, 'EMPTY_FILE', 'Upload the animation file as the request body');
    checkFile(q.type, data, fail);
    const fullScreen = q.fullScreen ? q.fullScreen === '1' || q.fullScreen === 'true' : q.type === 'mp4-alpha';
    if (q.type === 'mp4-alpha' && !fullScreen) fail(400, 'MP4_FULL_SCREEN', 'Alpha MP4 effects play full screen');
    const previous: Row | undefined = state.giftEffects[id];
    const fileId = uid().replace(/-/g, '');
    await files.put(fileId, data, TYPES[q.type].mime);
    const version = createHash('sha1').update(data).digest('hex').slice(0, 12);
    state.giftEffects[id] = { fileId, type: q.type, size: data.length, version, fullScreen, uploadedAt: now(), uploadedBy: u.id };
    if (previous) await files.remove(previous.fileId).catch(() => {});
    audit(u, 'gifts.effect.upload', 'gift', id, { type: q.type, size: data.length, fullScreen }); save();
    return { id, ...animsOf(id) };
  });
  route('delete', '/admin/gifts/:id/effect', async (req: any, u: Row) => {
    admin(u); const id = String(req.params.id); const previous: Row | undefined = state.giftEffects[id];
    if (previous) { delete state.giftEffects[id]; await files.remove(previous.fileId).catch(() => {}); audit(u, 'gifts.effect.remove', 'gift', id, {}); save(); }
    return { id, ...animsOf(id) };
  });
}

/** Cheap checks that the bytes really are the declared kind of file, so a broken upload never reaches every phone. */
function checkFile(type: AnimType, data: Buffer, fail: (s: number, c: string, m: string) => never) {
  if (type === 'lottie') {
    let json: Row | null = null; try { json = JSON.parse(data.toString('utf8')); } catch { /* handled below */ }
    if (!json || typeof json !== 'object' || !Array.isArray(json.layers) || typeof json.w !== 'number') fail(400, 'BAD_FILE', 'Not a Lottie JSON file');
  } else if (type === 'webp') {
    if (data.toString('ascii', 0, 4) !== 'RIFF' || data.toString('ascii', 8, 12) !== 'WEBP') fail(400, 'BAD_FILE', 'Not a WebP file');
  } else if (data.toString('ascii', 4, 8) !== 'ftyp') fail(400, 'BAD_FILE', 'Not an MP4 file');
}
