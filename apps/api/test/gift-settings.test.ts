import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';

test('gift settings: free daily gift with cap reset, recipient parcel days, admin price and GIF gifts', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'party-gift-settings-'));
  const server = createApp({ dataFile: join(dir, 'state.json'), demo: true });
  const previousKey = process.env.GIPHY_API_KEY;
  try {
    const api = request(server.app);
    const auth = (token: string) => ({ Authorization: 'Bearer ' + token });
    const a = (await api.post('/api/auth/demo').send({})).body.data;
    const b = (await api.post('/api/auth/demo').send({})).body.data;
    const boss = (await api.post('/api/auth/admin-demo').send({})).body.data;

    // Free gift: 25 on the first sign-in of the day, nothing more the same day.
    const first = (await api.post('/api/me/free-gifts/claim').set(auth(a.token)).send({}).expect(200)).body.data;
    assert.equal(first.granted, 25); assert.equal(first.quantity, 25); assert.equal(first.giftId, 'rose');
    const again = (await api.post('/api/me/free-gifts/claim').set(auth(a.token)).send({}).expect(200)).body.data;
    assert.equal(again.granted, 0); assert.equal(again.quantity, 25);
    const parcel = (await api.get('/api/me/gift-inventory').set(auth(a.token))).body.data.find((i: any) => i.free);
    assert.equal(parcel.quantity, 25);

    // Admin sets prices and days; non-admins cannot.
    await api.put('/api/admin/gifts/heart').set(auth(a.token)).send({ cost: 1 }).expect(403);
    await api.put('/api/admin/gifts/heart').set(auth(boss.token)).send({ cost: 7, days: 3 }).expect(200);
    await api.put('/api/admin/gift-settings').set(auth(boss.token)).send({ gifCost: 40 }).expect(200);
    const catalog = (await api.get('/api/gifts/catalog').expect(200)).body.data;
    assert.equal(catalog.gifts.find((g: any) => g.id === 'heart').cost, 7);
    assert.equal(catalog.gif.cost, 40); assert.equal(catalog.gif.enabled, false);

    // Sending puts the gift into the recipient's parcel for the admin's days, so they can use it too.
    const sent = (await api.post('/api/gifts/send').set(auth(a.token)).send({ recipientId: b.user.id, giftId: 'heart', quantity: 2, idempotencyKey: 'heart-key-1' }).expect(200)).body.data;
    assert.equal(sent.transaction.amount, 14); assert.equal(sent.transaction.from.id, a.user.id);
    const got = (await api.get('/api/me/gift-inventory').set(auth(b.token))).body.data.find((i: any) => i.giftId === 'heart');
    assert.equal(got.quantity, 2);
    const days = (Date.parse(got.expiresAt) - Date.now()) / 86400000; assert.ok(days > 2.9 && days <= 3);
    await api.post('/api/gifts/send').set(auth(b.token)).send({ recipientId: a.user.id, giftId: 'heart', inventoryId: got.id, quantity: 2, idempotencyKey: 'heart-key-2' }).expect(200);

    // Free roses can be sent from the parcel.
    await api.post('/api/gifts/send').set(auth(a.token)).send({ recipientId: b.user.id, giftId: 'rose', inventoryId: parcel.id, quantity: 5, idempotencyKey: 'free-rose-key' }).expect(200);

    // Disabled gifts disappear from the catalog and cannot be bought.
    await api.put('/api/admin/gifts/kiss').set(auth(boss.token)).send({ disabled: true }).expect(200);
    assert.ok(!(await api.get('/api/gifts/catalog')).body.data.gifts.some((g: any) => g.id === 'kiss'));
    await api.post('/api/gifts/send').set(auth(a.token)).send({ recipientId: b.user.id, giftId: 'kiss', idempotencyKey: 'kiss-key-1' }).expect(409);

    // GIF gifts need a GIPHY media id and cost the admin's GIF price.
    process.env.GIPHY_API_KEY = 'test-key';
    assert.equal((await api.get('/api/gifts/catalog')).body.data.gif.enabled, true);
    assert.equal((await api.get('/api/gifts/giphy-key').set(auth(a.token))).body.data.apiKey, 'test-key');
    await api.post('/api/gifts/send').set(auth(a.token)).send({ recipientId: b.user.id, giftId: 'giphy-gif', idempotencyKey: 'gif-key-0' }).expect(400);
    await api.post('/api/gifts/send').set(auth(a.token)).send({ recipientId: b.user.id, giftId: 'rose', giphy: { id: 'abc' }, idempotencyKey: 'gif-key-x' }).expect(400);
    const gif = (await api.post('/api/gifts/send').set(auth(a.token)).send({ recipientId: b.user.id, giftId: 'giphy-gif', giphy: { id: 'xT9IgDEI1iZyb2wqo8', aspect: 1.2 }, idempotencyKey: 'gif-key-1' }).expect(200)).body.data.transaction;
    assert.equal(gif.amount, 40); assert.equal(gif.giphy.id, 'xT9IgDEI1iZyb2wqo8');
  } finally {
    if (previousKey === undefined) delete process.env.GIPHY_API_KEY; else process.env.GIPHY_API_KEY = previousKey;
    await server.close(); rmSync(dir, { recursive: true, force: true });
  }
});

test('free gift: unused free gifts are all removed when they reach the cap', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'party-free-cap-'));
  const server = createApp({ dataFile: join(dir, 'state.json'), demo: true });
  try {
    const api = request(server.app);
    const a = (await api.post('/api/auth/demo').send({})).body.data;
    const boss = (await api.post('/api/auth/admin-demo').send({})).body.data;
    await api.put('/api/admin/gift-settings').set({ Authorization: 'Bearer ' + boss.token }).send({ freeDaily: 60, freeCap: 50 }).expect(200);
    const r = (await api.post('/api/me/free-gifts/claim').set({ Authorization: 'Bearer ' + a.token }).send({}).expect(200)).body.data;
    assert.equal(r.reset, true); assert.equal(r.quantity, 0); assert.equal(r.granted, 0);
  } finally { await server.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('gift wall: lit up counts for received and sent gifts, tiers, hidden gifts and rank', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'party-gift-wall-'));
  const server = createApp({ dataFile: join(dir, 'state.json'), demo: true });
  try {
    const api = request(server.app);
    const a = (await api.post('/api/auth/demo').send({})).body.data;
    const b = (await api.post('/api/auth/demo').send({})).body.data;
    const boss = (await api.post('/api/auth/admin-demo').send({})).body.data;
    const send = (giftId: string, quantity: number, key: string) => api.post('/api/gifts/send').set({ Authorization: 'Bearer ' + a.token }).send({ recipientId: b.user.id, giftId, quantity, idempotencyKey: key }).expect(200);
    await send('rose', 3, 'wall-key-1'); await send('heart', 1, 'wall-key-2');
    await api.put('/api/admin/gifts/kiss').set({ Authorization: 'Bearer ' + boss.token }).send({ disabled: true }).expect(200);
    const wall = (await api.get(`/api/users/${b.user.id}/gift-wall`).set({ Authorization: 'Bearer ' + a.token }).expect(200)).body.data;
    assert.equal(wall.litReceived, 2); assert.equal(wall.litSent, 0); assert.equal(wall.receivedValue, 3 * 10 + 50);
    assert.equal(wall.wall.find((g: any) => g.id === 'rose').received, 3);
    assert.equal(wall.wall.find((g: any) => g.id === 'kiss').available, false);
    assert.equal(wall.wall.find((g: any) => g.id === 'cloudtop-castle').tier, 'VIP');
    assert.equal(wall.wall.find((g: any) => g.id === 'star-frame').tier, 'SVIP');
    assert.ok(!wall.wall.some((g: any) => g.category === 'Parcel'));
    assert.equal(wall.gifts.length, 2); assert.ok(wall.rank >= 1);
    const top = (await api.get(`/api/users/${b.user.id}/gift-wall/rose`).set({ Authorization: 'Bearer ' + a.token }).expect(200)).body.data;
    assert.equal(top[0].user.id, a.user.id); assert.equal(top[0].quantity, 3);
    const mine = (await api.get(`/api/users/${a.user.id}/gift-wall`).set({ Authorization: 'Bearer ' + a.token }).expect(200)).body.data;
    assert.equal(mine.litSent, 2); assert.equal(mine.sentValue, 80); assert.equal(mine.rank, null);
  } finally { await server.close(); rmSync(dir, { recursive: true, force: true }); }
});
