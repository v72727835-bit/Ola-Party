import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';

test('seat emoji reactions need a seat and are rate limited', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'party-react-')); const server = createApp({ dataFile: join(dir, 'state.json'), demo: true });
  try {
    const api = request(server.app);
    const a = (await api.post('/api/auth/demo').send({})).body.data; const auth = { Authorization: 'Bearer ' + a.token };
    const room = (await api.post('/api/rooms').set(auth).send({ title: 'Emoji room' }).expect(200)).body.data;
    const seated = room.seats.some((s: any) => s.userId === a.user.id);
    if (!seated) await api.post(`/api/rooms/${room.id}/react`).set(auth).send({ emoji: 'fire' }).expect(403);
    if (!seated) await api.post(`/api/rooms/${room.id}/seats/1`).set(auth).send({ action: 'take' }).expect(200);
    const r = (await api.post(`/api/rooms/${room.id}/react`).set(auth).send({ emoji: 'fire' }).expect(200)).body.data;
    assert.equal(r.emoji, 'fire'); assert.equal(r.userId, a.user.id);
    await api.post(`/api/rooms/${room.id}/react`).set(auth).send({ emoji: 'fire' }).expect(429);
    await api.post(`/api/rooms/${room.id}/react`).set(auth).send({ emoji: '<script>' }).expect(400);
  } finally { await server.close(); rmSync(dir, { recursive: true, force: true }); }
});
