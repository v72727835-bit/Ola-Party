import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';

const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(32)]);

test('media uploads are type-checked and can be attached to posts', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'party-media-')); const server = createApp({ dataFile: join(dir, 'state.json'), demo: true });
  try {
    const api = request(server.app);
    const a = (await api.post('/api/auth/demo').send({})).body.data; const b = (await api.post('/api/auth/demo').send({})).body.data;
    const up = (t: string, kind: string, mime: string, body: Buffer) => api.post(`/api/media?kind=${kind}&mime=${encodeURIComponent(mime)}`).set({ Authorization: 'Bearer ' + t, 'Content-Type': 'application/octet-stream' }).send(body);
    await up(a.token, 'image', 'text/html', png).expect(415);
    await up(a.token, 'image', 'image/png', Buffer.from('<html>')).expect(415);
    const img = (await up(a.token, 'image', 'image/png', png).expect(200)).body.data;
    const vid = (await up(a.token, 'video', 'video/mp4', mp4).expect(200)).body.data;
    const file = await api.get(img.url).expect(200); assert.equal(file.headers['content-type'], 'image/png'); assert.equal(file.headers['x-content-type-options'], 'nosniff');
    const auth = { Authorization: 'Bearer ' + a.token };
    await api.post('/api/posts').set(auth).send({ text: '' }).expect(400);
    const post = (await api.post('/api/posts').set(auth).send({ text: 'Hello', media: [img.id, vid.id] }).expect(200)).body.data;
    assert.deepEqual(post.media.map((m: any) => m.kind), ['image', 'video']);
    await api.post('/api/posts').set({ Authorization: 'Bearer ' + b.token }).send({ media: [img.id] }).expect(400);
    const onlyPhoto = (await api.post('/api/posts').set(auth).send({ media: [img.id] }).expect(200)).body.data; assert.equal(onlyPhoto.text, '');
    const liked = (await api.post(`/api/posts/${post.id}/like`).set({ Authorization: 'Bearer ' + b.token }).send({}).expect(200)).body.data; assert.equal(liked.likes.length, 1);
  } finally { await server.close(); rmSync(dir, { recursive: true, force: true }); }
});
