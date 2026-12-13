import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';

test('video rooms track who is live on camera', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'party-video-')); const server = createApp({ dataFile: join(dir, 'state.json'), demo: true });
  try {
    const api = request(server.app);
    const a = (await api.post('/api/auth/demo').send({})).body.data; const auth = { Authorization: 'Bearer ' + a.token };
    const room = (await api.post('/api/rooms').set(auth).send({ title: 'Video room', mode: 'video' }).expect(200)).body.data;
    assert.equal(room.mode, 'video'); assert.deepEqual(room.cams, []);
    await api.post('/api/rooms').set(auth).send({ title: 'Bad', mode: 'tv' }).expect(400);
    const on = (await api.post(`/api/rooms/${room.id}/camera`).set(auth).send({ on: true }).expect(200)).body.data;
    assert.deepEqual(on.cams, [a.user.id]);
    const listed = (await api.get('/api/rooms').set(auth).expect(200)).body.data.find((r: any) => r.id === room.id);
    assert.equal(listed.mode, 'video'); assert.deepEqual(listed.cams, [a.user.id]);
    const seat = on.seats.find((s: any) => s.userId === a.user.id);
    const left = (await api.post(`/api/rooms/${room.id}/seats/${seat.index}`).set(auth).send({ action: 'leave' }).expect(200)).body.data;
    assert.deepEqual(left.cams ?? (await api.get('/api/rooms').set(auth)).body.data.find((r: any) => r.id === room.id).cams, []);
    await api.post(`/api/rooms/${room.id}/camera`).set(auth).send({ on: true }).expect(403);
    const party = (await api.patch(`/api/rooms/${room.id}`).set(auth).send({ mode: 'party' }).expect(200)).body.data;
    assert.equal(party.mode, 'party');
  } finally { await server.close(); rmSync(dir, { recursive: true, force: true }); }
});
