import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';

test('entry gifts: buy with coins, equip, show on room entry, transfer only what you own', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'party-entry-')); const server = createApp({ dataFile: join(dir, 'state.json'), demo: true });
  try {
    const api = request(server.app);
    const a = (await api.post('/api/auth/demo').send({})).body.data;
    const b = (await api.post('/api/auth/demo').send({})).body.data;
    const auth = (t: string) => ({ Authorization: 'Bearer ' + t });
    const shop = (await api.get('/api/entry-gifts/shop').set(auth(a.token)).expect(200)).body.data.gifts;
    assert.ok(shop.length > 180); assert.ok(!shop.some((g: any) => g.category === 'Parcel' || g.giphy));
    const rose = shop.find((g: any) => g.id === 'rose');
    const before = (await api.get('/api/me').set(auth(a.token))).body.data.coins;
    const bought = (await api.post('/api/entry-gifts/buy').set(auth(a.token)).send({ giftId: 'rose', quantity: 3 }).expect(200)).body.data;
    assert.equal(bought.coins, before - rose.cost * 3); assert.equal(bought.equipped, 'rose'); assert.equal(bought.items[0].quantity, 3);
    await api.post('/api/entry-gifts/buy').set(auth(a.token)).send({ giftId: 'like', quantity: 1 }).expect(404);
    await api.post('/api/entry-gifts/equip').set(auth(a.token)).send({ giftId: 'heart' }).expect(403);

    const room = (await api.post('/api/rooms').set(auth(b.token)).send({ title: 'Entry room' }).expect(200)).body.data;
    await api.post(`/api/rooms/${room.id}/join`).set(auth(a.token)).send({}).expect(200);
    await api.post('/api/entry-gifts/transfer').set(auth(a.token)).send({ recipientId: b.user.id, giftId: 'rose', quantity: 4, roomId: room.id }).expect(409);
    const sent = (await api.post('/api/entry-gifts/transfer').set(auth(a.token)).send({ recipientId: b.user.id, giftId: 'rose', quantity: 2, roomId: room.id }).expect(200)).body.data;
    assert.equal(sent.items[0].quantity, 1); assert.equal(sent.transaction.type, 'entry-gift-transfer');
    const theirs = (await api.get('/api/me/entry-gifts').set(auth(b.token))).body.data;
    assert.equal(theirs.items[0].quantity, 2); assert.equal(theirs.equipped, 'rose');
    const last = (await api.post('/api/entry-gifts/transfer').set(auth(a.token)).send({ recipientId: b.user.id, giftId: 'rose', quantity: 1 }).expect(200)).body.data;
    assert.equal(last.items.length, 0); assert.equal(last.equipped, null);
    await api.post('/api/entry-gifts/transfer').set(auth(a.token)).send({ recipientId: a.user.id, giftId: 'rose', quantity: 1 }).expect(400);
  } finally { await server.close?.(); rmSync(dir, { recursive: true, force: true }); }
});
