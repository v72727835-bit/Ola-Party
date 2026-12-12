import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { TESTER_BALANCE, TESTER_REFILL_BELOW } from '../src/test-accounts.js';

test('TEST_ACCOUNTS creates a login with coins and diamonds that never run out', async () => {
  process.env.TEST_ACCOUNTS = ' QA@Test.dev:qa-pass-1234 , bad-entry, short@test.dev:123';
  const dir = mkdtempSync(join(tmpdir(), 'party-tester-')); const file = join(dir, 'state.json');
  let server = createApp({ dataFile: file, demo: false }); let api = request(server.app);
  try {
    await api.post('/api/auth/login').send({ email: 'short@test.dev', password: '123' }).expect(401);
    const qa = (await api.post('/api/auth/login').send({ email: 'qa@test.dev', password: 'qa-pass-1234' }).expect(200)).body.data;
    assert.equal(qa.user.coins, TESTER_BALANCE); assert.equal(qa.user.diamonds, TESTER_BALANCE); assert.ok(qa.user.level >= 50);
    const H = { Authorization: 'Bearer ' + qa.token };
    // Spend coins on a gift to someone else.
    const other = (await api.post('/api/auth/register').send({ name: 'Other', email: 'other@test.dev', password: 'other-pass-123' })).body.data;
    const gifts = (await api.get('/api/gifts').set(H)).body.data;
    const gift = (gifts.gifts || gifts).find((g: any) => g.cost > 0 && !g.giphy && g.category !== 'Parcel' && !g.disabled);
    const sent = await api.post('/api/gifts/send').set(H).send({ recipientId: other.user.id, giftId: gift.id, quantity: 1, idempotencyKey: 'tester-gift-1' }).expect(200);
    assert.equal(sent.body.data.balance, TESTER_BALANCE - gift.cost);
    // A normal user does not get the top up.
    const w = (await api.get('/api/wallet').set({ Authorization: 'Bearer ' + other.token })).body.data;
    assert.equal(w.coins, 0);
    await server.close();
    // Restart with the same data: account kept, balance refilled once it falls low.
    server = createApp({ dataFile: file, demo: false }); api = request(server.app);
    const again = (await api.post('/api/auth/login').send({ email: 'qa@test.dev', password: 'qa-pass-1234' }).expect(200)).body.data;
    assert.ok(again.user.coins > TESTER_REFILL_BELOW);
  } finally { delete process.env.TEST_ACCOUNTS; await server.close(); }
});
