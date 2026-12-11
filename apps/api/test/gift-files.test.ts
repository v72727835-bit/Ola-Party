import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { BUILTIN_DIR } from '../src/gift-anims.js';

test('gift files: catalog lists downloadable animations, built-in files are served, admins upload and remove effects', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'party-gift-files-'));
  const server = createApp({ dataFile: join(dir, 'state.json'), demo: true });
  try {
    const api = request(server.app);
    const auth = (token: string) => ({ Authorization: 'Bearer ' + token });
    const a = (await api.post('/api/auth/demo').send({})).body.data;
    const boss = (await api.post('/api/auth/admin-demo').send({})).body.data;

    // Every gift says which file to download; Lottie for panel art, alpha MP4 for full-screen shows.
    const catalog = (await api.get('/api/gifts/catalog').expect(200)).body.data;
    const rose = catalog.gifts.find((g: any) => g.id === 'rose');
    assert.equal(rose.anim.type, 'lottie'); assert.match(rose.anim.url, /^\/api\/gift-files\/builtin\/lottie\/.+\.json\?v=[0-9a-f]{12}$/);
    const rocket = catalog.gifts.find((g: any) => g.id === 'rocket');
    assert.equal(rocket.bigAnim.type, 'mp4-alpha'); assert.equal(rocket.bigAnim.fullScreen, true); assert.ok(rocket.bigAnim.size > 10000);

    // Built-in files are served with long-lived cache headers, and paths cannot escape the folder.
    const file = await api.get(rose.anim.url).expect(200);
    assert.match(file.headers['cache-control'], /immutable/);
    const mp4 = await api.get(rocket.bigAnim.url).expect(200);
    assert.equal(mp4.headers['content-type'], 'video/mp4');
    await api.get('/api/gift-files/builtin/lottie/..%2Findex.json').expect(404);
    await api.get('/api/gift-files/builtin/secret/x.json').expect(404);

    // Admin upload: only admins, only real files of the declared type.
    const lottie = readFileSync(join(BUILTIN_DIR, rose.anim.url.split('?')[0].replace('/api/gift-files/builtin/', '')));
    await api.put('/api/admin/gifts/heart/effect?type=lottie').set(auth(a.token)).set('Content-Type', 'application/octet-stream').send(lottie).expect(403);
    await api.put('/api/admin/gifts/heart/effect?type=webp').set(auth(boss.token)).set('Content-Type', 'application/octet-stream').send(lottie).expect(400);
    await api.put('/api/admin/gifts/nope/effect?type=lottie').set(auth(boss.token)).set('Content-Type', 'application/octet-stream').send(lottie).expect(404);
    const upRes = await api.put('/api/admin/gifts/heart/effect?type=lottie').set(auth(boss.token)).set('Content-Type', 'application/octet-stream').send(lottie); assert.equal(upRes.status, 200, JSON.stringify(upRes.body)); const up = upRes.body.data;
    assert.match(up.anim.url, /^\/api\/gift-files\/u\/[0-9a-f]+\?v=/);
    const served = await api.get(up.anim.url).expect(200);
    assert.equal(Number(served.headers['content-length']), lottie.length); assert.match(served.headers['content-type'], /^application\/json/);
    assert.equal((await api.get('/api/gifts/catalog')).body.data.gifts.find((g: any) => g.id === 'heart').anim.url, up.anim.url);

    // A full-screen MP4 upload becomes the gift's big effect.
    const video = readFileSync(join(BUILTIN_DIR, 'mp4/rocket.mp4'));
    const big = (await api.put('/api/admin/gifts/heart/effect?type=mp4-alpha').set(auth(boss.token)).set('Content-Type', 'video/mp4').send(video).expect(200)).body.data;
    assert.equal(big.bigAnim.type, 'mp4-alpha'); assert.notEqual(big.anim?.url, up.anim.url);
    await api.get(up.anim.url).expect(404);

    // Removing the upload falls back to the built-in file.
    const back = (await api.delete('/api/admin/gifts/heart/effect').set(auth(boss.token)).expect(200)).body.data;
    assert.equal(back.bigAnim, undefined); assert.match(back.anim.url, /builtin/);
    await api.get(big.bigAnim.url).expect(404);
  } finally { await server.close(); rmSync(dir, { recursive: true, force: true }); }
});
