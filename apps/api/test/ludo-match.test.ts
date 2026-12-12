import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';

// Short quick-match wait for the tests. Must be set before the app is loaded.
process.env.LUDO_MATCH_WAIT_MS = '1500';
const { createApp } = await import('../src/app.js');
const { planMatches } = await import('../src/ludo-match.js');

const A = (t: string) => ({ Authorization: 'Bearer ' + t });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const setup = (name: string) => {
  const server = createApp({ dataFile: join(mkdtempSync(join(tmpdir(), name)), 'state.json'), demo: true }); const api = request(server.app);
  const reg = async (n: string) => (await api.post('/api/auth/register').send({ name: n, email: `${n.toLowerCase()}@${name}.dev`, password: 'test-pass-123' })).body.data;
  const credit = (t: string) => api.post('/api/wallet/demo-credit').set(A(t)).send({ amount: 1000 }).expect(200);
  return { server, api, reg, credit };
};

test('planMatches: four at once, wait then start, bots only in free games', () => {
  const e = (userId: string, stake: number, at: number) => ({ userId, stake, at, seen: at });
  const four = planMatches([e('a', 0, 0), e('b', 0, 1), e('c', 0, 2), e('d', 0, 3), e('x', 50, 0)], 10, 1000);
  assert.deepEqual(four.tables, [{ stake: 0, humans: ['a', 'b', 'c', 'd'], bots: 0 }]); assert.deepEqual(four.noMatch, []);
  assert.deepEqual(planMatches([e('a', 0, 0), e('b', 0, 1)], 500, 1000).tables, []); // still waiting
  assert.deepEqual(planMatches([e('a', 0, 0), e('b', 0, 1)], 1000, 1000).tables, [{ stake: 0, humans: ['a', 'b'], bots: 2 }]);
  assert.deepEqual(planMatches([e('a', 100, 0), e('b', 100, 1)], 1000, 1000).tables, [{ stake: 100, humans: ['a', 'b'], bots: 0 }]);
  const alone = planMatches([e('a', 100, 0)], 1000, 1000); assert.deepEqual(alone.tables, []); assert.deepEqual(alone.noMatch, ['a']);
});

test('ludo invite: DM card, one per person, invited friend joins the table and the room', async () => {
  const { server, api, reg, credit } = setup('party-ludo-invite-');
  try {
    const host = await reg('Hosti'), friend = await reg('Friendi'), stranger = await reg('Strangeri');
    await credit(host.token); await credit(friend.token);
    const room = (await api.post('/api/rooms').set(A(host.token)).send({ title: 'Invite room' })).body.data;
    const g = (await api.post('/api/games/ludo').set(A(host.token)).send({ roomId: room.id, stake: 50 }).expect(200)).body.data;
    const invitees = (await api.get(`/api/games/${g.id}/ludo-invitees`).set(A(host.token)).expect(200)).body.data;
    assert.ok(Array.isArray(invitees));
    await api.post(`/api/games/${g.id}/ludo-invite`).set(A(host.token)).send({ userId: host.user.id }).expect(400);
    const m = (await api.post(`/api/games/${g.id}/ludo-invite`).set(A(host.token)).send({ userId: friend.user.id }).expect(200)).body.data;
    assert.equal(m.kind, 'ludo-invite'); assert.equal(m.toId, friend.user.id); assert.equal(m.gameId, g.id); assert.equal(m.stake, 50); assert.equal(m.roomId, undefined);
    const again = (await api.post(`/api/games/${g.id}/ludo-invite`).set(A(host.token)).send({ userId: friend.user.id }).expect(200)).body.data;
    assert.equal(again.id, m.id); // no second invite
    const dms = (await api.get(`/api/users/${host.user.id}/messages`).set(A(friend.token)).expect(200)).body.data;
    assert.ok(dms.some((x: any) => x.id === m.id));
    // The invite card can read the table; someone who wasn't invited can't.
    const card = (await api.get(`/api/games/${g.id}/ludo`).set(A(friend.token)).expect(200)).body.data;
    assert.equal(card.status, 'waiting'); assert.equal(card.roomTitle, 'Invite room');
    await api.get(`/api/games/${g.id}/ludo`).set(A(stranger.token)).expect(403);
    await api.post(`/api/games/${g.id}/ludo-accept`).set(A(stranger.token)).send({}).expect(403);
    const joined = (await api.post(`/api/games/${g.id}/ludo-accept`).set(A(friend.token)).send({}).expect(200)).body.data;
    assert.equal(joined.players.length, 2); assert.ok(joined.paid.includes(friend.user.id));
    const r = (await api.get(`/api/rooms/${room.id}`).set(A(friend.token)).expect(200)).body.data;
    assert.ok(r.members.includes(friend.user.id));
    // No invites once the game is running.
    await api.post(`/api/games/${g.id}/ludo-start`).set(A(host.token)).send({}).expect(200);
    await api.post(`/api/games/${g.id}/ludo-invite`).set(A(host.token)).send({ userId: stranger.user.id }).expect(409);
  } finally { await server.close(); }
});

test('ludo quick match: four players start at once, a lone free player gets computer players, coin search with nobody refunds nothing', async () => {
  const { server, api, reg, credit } = setup('party-ludo-match-');
  try {
    const p = [await reg('Matcha'), await reg('Matchb'), await reg('Matchc'), await reg('Matchd')];
    for (const x of p.slice(0, 3)) assert.equal((await api.post('/api/ludo/match').set(A(x.token)).send({ stake: 0 }).expect(200)).body.data.status, 'searching');
    const last = (await api.post('/api/ludo/match').set(A(p[3].token)).send({ stake: 0 }).expect(200)).body.data;
    assert.equal(last.status, 'matched');
    const views = await Promise.all(p.map(async x => (await api.get('/api/ludo/match').set(A(x.token))).body.data));
    assert.ok(views.every(v => v.status === 'matched' && v.gameId === last.gameId));
    const game = (await api.get(`/api/games/${last.gameId}/ludo`).set(A(p[0].token)).expect(200)).body.data;
    assert.equal(game.status, 'playing'); assert.equal(game.players.length, 4); assert.ok(game.players.every((x: any) => !x.bot));

    // Alone in a free search: after the wait, three computer players join.
    const solo = await reg('Matche');
    await api.post('/api/ludo/match').set(A(solo.token)).send({ stake: 0 }).expect(200);
    await sleep(2300);
    const sv = (await api.get('/api/ludo/match').set(A(solo.token))).body.data;
    assert.equal(sv.status, 'matched');
    const sg = (await api.get(`/api/games/${sv.gameId}/ludo`).set(A(solo.token))).body.data;
    assert.equal(sg.players.filter((x: any) => x.bot).length, 3);

    // Alone in a coin search: no computer players and no charge.
    const coinA = await reg('Coina'); await credit(coinA.token);
    const before = (await api.get('/api/wallet').set(A(coinA.token))).body.data.coins;
    await api.post('/api/ludo/match').set(A(coinA.token)).send({ stake: 50 }).expect(200);
    await sleep(2300);
    assert.equal((await api.get('/api/ludo/match').set(A(coinA.token))).body.data.status, 'no-match');
    assert.equal((await api.get('/api/wallet').set(A(coinA.token))).body.data.coins, before);

    // Two coin players: matched after the wait, each pays the entry fee.
    const coinB = await reg('Coinb'); await credit(coinB.token);
    await api.post('/api/ludo/match').set(A(coinA.token)).send({ stake: 50 }).expect(200);
    await api.post('/api/ludo/match').set(A(coinB.token)).send({ stake: 50 }).expect(200);
    await sleep(2300);
    const cv = (await api.get('/api/ludo/match').set(A(coinB.token))).body.data;
    assert.equal(cv.status, 'matched');
    assert.equal((await api.get('/api/wallet').set(A(coinA.token))).body.data.coins, before - 50);

    // Cancel leaves the queue.
    const quitter = await reg('Matchq'); await credit(quitter.token);
    await api.post('/api/ludo/match').set(A(quitter.token)).send({ stake: 100 }).expect(200);
    assert.equal((await api.post('/api/ludo/match/cancel').set(A(quitter.token)).send({}).expect(200)).body.data.status, 'idle');
    assert.equal((await api.get('/api/ludo/match').set(A(quitter.token))).body.data.status, 'idle');
  } finally { await server.close(); }
});
