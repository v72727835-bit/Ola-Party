import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { ludoCoins, prizeOf, streakBonus } from '../src/ludo-coins.js';

test('ludo prize keeps a 10% cut, streak bonus starts at 3 wins and stays below the cut', () => {
  assert.equal(prizeOf(200), 180); assert.equal(prizeOf(0), 0); assert.equal(prizeOf(150), 135);
  assert.equal(streakBonus(2, 100), 0); assert.equal(streakBonus(3, 100), 10); assert.equal(streakBonus(9, 100), 10); assert.equal(streakBonus(5, 0), 0);
  // 2-player cut = 20% of the entry fee, bonus = 10%: farming with a friend always loses coins.
  assert.ok(streakBonus(3, 50) < 100 - prizeOf(100));
});

test('ludo settle: winner paid once, streak grows only in games with 2+ people', () => {
  const users = [{ id: 'a', coins: 0 }, { id: 'b', coins: 0 }] as Record<string, any>[];
  const ctx = { route: () => {}, state: { users, ledger: [] as any[] }, save: () => {}, uid: () => Math.random().toString(36), now: () => new Date().toISOString(), fail: (s: number, c: string) => { throw new Error(c); }, io: { to: () => ({ emit: () => {} }) } };
  const { settle } = ludoCoins(ctx);
  const game = (winnerId: string) => ({ id: 'g', status: 'finished', winnerId, playerIds: ['a', 'b'], bots: {}, stake: 100, paid: ['a', 'b'] } as Record<string, any>);
  for (let i = 0; i < 3; i++) { const g = game('a'); settle(g); settle(g); }
  assert.equal(users[0].ludoStats.streak, 3); assert.equal(users[0].ludoStats.wins, 3); assert.equal(users[1].ludoStats.streak, 0);
  assert.equal(users[0].coins, 180 * 3 + 10); // third win brings the streak bonus
  const lose = game('b'); settle(lose); assert.equal(users[0].ludoStats.streak, 0); assert.equal(users[0].ludoStats.bestStreak, 3);
  // A win against computer players only: counts as played/won, not as a streak.
  const solo = { id: 'h', status: 'finished', winnerId: 'b', playerIds: ['b', 'bot-1'], bots: { 'bot-1': {} }, stake: 0, paid: [] }; settle(solo);
  assert.equal(users[1].ludoStats.streak, 1); assert.equal(users[1].ludoStats.wins, 2);
});

test('ludo coin game API: entry fee, refund, no computer players, quit pays the winner, props shop', async () => {
  const server = createApp({ dataFile: join(mkdtempSync(join(tmpdir(), 'party-ludo-coins-')), 'state.json'), demo: true }); const api = request(server.app);
  try {
    const reg = async (name: string) => (await api.post('/api/auth/register').send({ name, email: name + '@ludo.dev', password: 'test-pass-123' })).body.data;
    const A = (t: string) => ({ Authorization: 'Bearer ' + t });
    const coins = async (t: string) => (await api.get('/api/wallet').set(A(t))).body.data.coins;
    const host = await reg('Hostc'), guest = await reg('Guestc'), poor = await reg('Poorc');
    await api.post('/api/wallet/demo-credit').set(A(host.token)).send({ amount: 1000 }).expect(200);
    await api.post('/api/wallet/demo-credit').set(A(guest.token)).send({ amount: 1000 }).expect(200);
    const room = (await api.post('/api/rooms').set(A(host.token)).send({ title: 'Coin room' })).body.data;
    for (const p of [guest, poor]) await api.post(`/api/rooms/${room.id}/join`).set(A(p.token)).send({}).expect(200);

    await api.post('/api/games/ludo').set(A(host.token)).send({ roomId: room.id, stake: 77 }).expect(400); // not a listed fee
    const g = (await api.post('/api/games/ludo').set(A(host.token)).send({ roomId: room.id, stake: 100 }).expect(200)).body.data;
    assert.equal(g.stake, 100); assert.equal(await coins(host.token), 900);
    await api.post(`/api/games/${g.id}/ludo-bot`).set(A(host.token)).send({}).expect(409);
    const short = await api.post(`/api/games/${g.id}/ludo-join`).set(A(poor.token)).send({}).expect(409); assert.equal(short.body.error?.code ?? short.body.code, 'INSUFFICIENT_COINS');
    await api.post(`/api/games/${g.id}/ludo-join`).set(A(guest.token)).send({}).expect(200); assert.equal(await coins(guest.token), 900);
    await api.post(`/api/games/${g.id}/ludo-leave`).set(A(guest.token)).send({}).expect(200); assert.equal(await coins(guest.token), 1000);
    await api.post(`/api/games/${g.id}/ludo-join`).set(A(guest.token)).send({}).expect(200);
    await api.post(`/api/games/${g.id}/ludo-start`).set(A(host.token)).send({}).expect(200);
    const done = (await api.post(`/api/games/${g.id}/ludo-quit`).set(A(guest.token)).send({}).expect(200)).body.data;
    assert.equal(done.status, 'finished'); assert.equal(done.winnerId, host.user.id); assert.deepEqual({ pot: done.result.pot, prize: done.result.prize }, { pot: 200, prize: 180 });
    assert.equal(await coins(host.token), 1080); assert.equal(await coins(guest.token), 900);
    const me = (await api.get('/api/ludo/me').set(A(host.token)).expect(200)).body.data;
    assert.equal(me.stats.wins, 1); assert.equal(me.stats.streak, 1); assert.equal(me.stats.coinsWon, 180);

    // Host leaves a lobby: their fee comes back and the guest becomes host. When the last player leaves, the table closes.
    const g2 = (await api.post('/api/games/ludo').set(A(host.token)).send({ roomId: room.id, stake: 50 }).expect(200)).body.data;
    await api.post(`/api/games/${g2.id}/ludo-join`).set(A(guest.token)).send({}).expect(200);
    const handed = (await api.post(`/api/games/${g2.id}/ludo-leave`).set(A(host.token)).send({}).expect(200)).body.data;
    assert.equal(handed.hostId, guest.user.id); assert.equal(await coins(host.token), 1080); assert.equal(await coins(guest.token), 850);
    const closed = (await api.post(`/api/games/${g2.id}/ludo-leave`).set(A(guest.token)).send({}).expect(200)).body.data;
    assert.equal(closed.cancelled, true); assert.equal(closed.result, undefined); assert.equal(await coins(guest.token), 900);

    // Props: buy, equip, and the skin shows up in new games.
    await api.post('/api/ludo/props/dice-midnight/buy').set(A(poor.token)).send({}).expect(409);
    const bought = (await api.post('/api/ludo/props/dice-midnight/buy').set(A(host.token)).send({}).expect(200)).body.data;
    assert.equal(bought.coins, 780); assert.equal(bought.equipped.dice, 'dice-midnight');
    await api.post('/api/ludo/props/dice-midnight/buy').set(A(host.token)).send({}).expect(409);
    await api.post('/api/ludo/props/token-crown/equip').set(A(host.token)).send({}).expect(403);
    await api.post('/api/ludo/props/dice-classic/equip').set(A(host.token)).send({}).expect(200);
    await api.post('/api/ludo/props/dice-midnight/equip').set(A(host.token)).send({}).expect(200);
    const g3 = (await api.post('/api/games/ludo').set(A(host.token)).send({ roomId: room.id }).expect(200)).body.data;
    assert.equal(g3.stake, 0); assert.equal(g3.skins[host.user.id].dice, 'dice-midnight');
    const ledger = (await api.get('/api/wallet').set(A(host.token))).body.data.ledger.map((l: any) => l.type);
    for (const t of ['ludo-entry', 'ludo-refund', 'ludo-win', 'ludo-prop']) assert.ok(ledger.includes(t), t);
  } finally { await server.close(); }
});
