import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';

test('royal rides can be bought, shown on room entry and sent on', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'party-rides-')); const dataFile = join(dir, 'state.json');
  const auth = (t: string) => ({ Authorization: 'Bearer ' + t });
  let server = createApp({ dataFile, demo: true });
  const first = request(server.app);
  const a = (await first.post('/api/auth/demo').send({})).body.data;
  const b = (await first.post('/api/auth/demo').send({})).body.data;
  await server.close();
  const state = JSON.parse(readFileSync(dataFile, 'utf8')); state.users.find((u: any) => u.id === a.user.id).coins = 20000; writeFileSync(dataFile, JSON.stringify(state));
  server = createApp({ dataFile, demo: true });
  try {
    const api = request(server.app);
    const shop = (await api.get('/api/entry-gifts/shop').set(auth(a.token)).expect(200)).body.data;
    assert.deepEqual(shop.rides.map((r: any) => r.id), ['ride-royal-rath', 'ride-dragon-rider', 'ride-black-gold']);
    const bought = (await api.post('/api/entry-gifts/buy').set(auth(a.token)).send({ giftId: 'ride-royal-rath', quantity: 2 }).expect(200)).body.data;
    assert.equal(bought.coins, 20000 - 4999 * 2); assert.equal(bought.equipped, 'ride-royal-rath'); assert.equal(bought.items[0].gift.name, 'Royal Rath');
    await api.post('/api/entry-gifts/buy').set(auth(a.token)).send({ giftId: 'ride-nope', quantity: 1 }).expect(404);
    const room = (await api.post('/api/rooms').set(auth(b.token)).send({ title: 'Ride room' }).expect(200)).body.data;
    await api.post(`/api/rooms/${room.id}/join`).set(auth(a.token)).send({}).expect(200);
    const sent = (await api.post('/api/entry-gifts/transfer').set(auth(a.token)).send({ recipientId: b.user.id, giftId: 'ride-royal-rath', quantity: 1, roomId: room.id }).expect(200)).body.data;
    assert.equal(sent.items[0].quantity, 1);
    const theirs = (await api.get('/api/me/entry-gifts').set(auth(b.token))).body.data;
    assert.equal(theirs.equipped, 'ride-royal-rath'); assert.equal(theirs.items[0].gift.name, 'Royal Rath');
  } finally { await server.close(); rmSync(dir, { recursive: true, force: true }); }
});
