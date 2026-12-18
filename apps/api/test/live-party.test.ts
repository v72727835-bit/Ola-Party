import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { seatReport, trackSeats } from '../src/live-party.js';

const setup = async () => {
  const server = createApp({ dataFile: join(mkdtempSync(join(tmpdir(), 'party-live-')), 'state.json'), demo: true }); const api = request(server.app);
  const reg = async (name: string) => (await api.post('/api/auth/register').send({ name, email: name.toLowerCase() + '@x.dev', password: 'test-pass-123' }).expect(200)).body.data;
  const A = (t: string) => ({ Authorization: 'Bearer ' + t });
  return { server, api, reg, A };
};

test('photo likes and photo views reach the inbox lists', async () => {
  const { server, api, reg, A } = await setup();
  try {
    const a = await reg('Asha'), b = await reg('Bilal');
    const liked = (await api.post(`/api/users/${a.user.id}/photo-like`).set(A(b.token)).expect(200)).body.data;
    assert.deepEqual(liked, { liked: true, likes: 1 });
    await api.post(`/api/users/${a.user.id}/photo-like`).set(A(a.token)).expect(400);
    const likes = (await api.get('/api/me/photo-likes').set(A(a.token)).expect(200)).body.data;
    assert.equal(likes[0].user.id, b.user.id);
    const social = (await api.get(`/api/users/${a.user.id}/social`).set(A(b.token)).expect(200)).body.data;
    assert.equal(social.photoLikes, 1); assert.equal(social.likedByMe, true);
    assert.equal((await api.get(`/api/users/${a.user.id}`).set(A(b.token))).body.data.photoLikes, 1);
    await api.post(`/api/users/${a.user.id}/photo-view`).set(A(b.token)).expect(200);
    const visitors = (await api.get('/api/me/visitors').set(A(a.token))).body.data;
    assert.equal(visitors[0].kind, 'photo');
    const notes = (await api.get('/api/me/notifications').set(A(a.token))).body.data;
    assert.ok(notes.some((n: any) => n.type === 'photo-like'));
    await api.delete(`/api/users/${a.user.id}/photo-like`).set(A(b.token)).expect(200);
    assert.equal((await api.get('/api/me/photo-likes').set(A(a.token))).body.data.length, 0);
  } finally { await server.close(); }
});

test('VIP ID badges: admin price, buy, equip, shown on the public profile', async () => {
  const { server, api, reg, A } = await setup();
  try {
    const admin = (await api.post('/api/auth/admin-demo').expect(200)).body.data; const u = await reg('Chetan');
    const list = (await api.get('/api/id-badges').set(A(u.token)).expect(200)).body.data;
    assert.equal(list.length, 12); assert.deepEqual(list.slice(0, 10).map((b: any) => b.label), Array.from({ length: 10 }, (_, i) => `VIP ${i + 1}`));
    assert.ok(list.some((b: any) => b.id === 'vip-silver') && list.some((b: any) => b.id === 'vip-gold'));
    await api.put('/api/admin/id-badges/vip-3').set(A(u.token)).send({ price: 50 }).expect(403);
    assert.equal((await api.put('/api/admin/id-badges/vip-3').set(A(admin.token)).send({ price: 50, days: 30 }).expect(200)).body.data.price, 50);
    await api.post('/api/id-badges/vip-3/buy').set(A(u.token)).expect(409); // no coins yet
    await api.post('/api/wallet/demo-credit').set(A(u.token)).send({ amount: 100 }).expect(200);
    const bought = (await api.post('/api/id-badges/vip-3/buy').set(A(u.token)).expect(200)).body.data;
    assert.equal(bought.coins, 50); assert.equal(bought.idBadge.label, 'VIP 3');
    const pub = (await api.get(`/api/users/${u.user.id}`).set(A(admin.token))).body.data; assert.equal(pub.idBadge.id, 'vip-3');
    await api.post('/api/id-badges/vip-3/equip').set(A(u.token)).send({ on: false }).expect(200);
    assert.equal((await api.get(`/api/users/${u.user.id}`).set(A(admin.token))).body.data.idBadge, null);
    await api.post('/api/id-badges/vip-gold/equip').set(A(u.token)).send({ on: true }).expect(403);
  } finally { await server.close(); }
});

test('room invites go only to friends and people you follow, as a card in messages', async () => {
  const { server, api, reg, A } = await setup();
  try {
    const a = await reg('Deepa'), b = await reg('Esha'), c = await reg('Farhan');
    await api.post(`/api/users/${b.user.id}/follow`).set(A(a.token)).expect(200);
    const r = (await api.post('/api/rooms').set(A(a.token)).send({ title: 'Evening chai' }).expect(200)).body.data;
    const people = (await api.get(`/api/rooms/${r.id}/invitees`).set(A(a.token)).expect(200)).body.data;
    assert.deepEqual(people.map((p: any) => p.id), [b.user.id]);
    await api.post(`/api/rooms/${r.id}/invite`).set(A(a.token)).send({ userIds: [c.user.id] }).expect(403);
    await api.post(`/api/rooms/${r.id}/invite`).set(A(a.token)).send({ userIds: [b.user.id] }).expect(200);
    const msgs = (await api.get(`/api/users/${a.user.id}/messages`).set(A(b.token))).body.data;
    assert.equal(msgs[0].kind, 'room-invite'); assert.equal(msgs[0].roomTitle, 'Evening chai'); assert.equal(msgs[0].roomId, r.id);
  } finally { await server.close(); }
});

test('a new profile photo sends friends a like-me message; relations lists', async () => {
  const { server, api, reg, A } = await setup();
  try {
    const a = await reg('Gauri'), b = await reg('Harsh'), c = await reg('Irfan');
    await api.post(`/api/users/${b.user.id}/follow`).set(A(a.token)); await api.post(`/api/users/${a.user.id}/follow`).set(A(b.token));
    await api.post(`/api/users/${a.user.id}/follow`).set(A(c.token));
    const png = 'data:image/png;base64,' + Buffer.from('fakepng').toString('base64');
    await api.post('/api/me/photo').set(A(a.token)).send({ data: png }).expect(200);
    assert.equal((await api.get(`/api/users/${a.user.id}/messages`).set(A(b.token))).body.data.at(-1).kind, 'photo-update');
    assert.equal((await api.get(`/api/users/${a.user.id}/messages`).set(A(c.token))).body.data.length, 0);
    const rel = async (type: string) => (await api.get(`/api/users/${a.user.id}/relations?type=${type}`).set(A(a.token)).expect(200)).body.data.map((x: any) => x.id).sort();
    assert.deepEqual(await rel('friends'), [b.user.id]);
    assert.deepEqual(await rel('followers'), [b.user.id, c.user.id].sort());
    assert.deepEqual(await rel('following'), [b.user.id]);
  } finally { await server.close(); }
});

test('admin broadcast shows in every inbox with a count', async () => {
  const { server, api, reg, A } = await setup();
  try {
    const admin = (await api.post('/api/auth/admin-demo').expect(200)).body.data; const u = await reg('Jaya');
    await api.post('/api/admin/broadcast').set(A(u.token)).send({ text: 'hi' }).expect(403);
    await api.post('/api/admin/broadcast').set(A(admin.token)).send({ text: 'Diwali event tonight at 8 PM' }).expect(200);
    await api.post('/api/admin/broadcast').set(A(admin.token)).send({ text: 'Double coins weekend' }).expect(200);
    let inbox = (await api.get('/api/me/broadcasts').set(A(u.token))).body.data;
    assert.equal(inbox.total, 2); assert.equal(inbox.unread, 2); assert.equal(inbox.items[0].text, 'Double coins weekend');
    await api.post('/api/me/broadcasts/read').set(A(u.token)).expect(200);
    inbox = (await api.get('/api/me/broadcasts').set(A(u.token))).body.data; assert.equal(inbox.unread, 0);
  } finally { await server.close(); }
});

test('gift totals, seat time and room gifting reports', async () => {
  const { server, api, reg, A } = await setup();
  try {
    const admin = (await api.post('/api/auth/admin-demo').expect(200)).body.data; const a = await reg('Kabir'), b = await reg('Lata');
    const r = (await api.post('/api/rooms').set(A(a.token)).send({ title: 'Music adda' }).expect(200)).body.data;
    await api.post(`/api/rooms/${r.id}/join`).set(A(b.token)).expect(200);
    await api.post(`/api/rooms/${r.id}/seats/3`).set(A(b.token)).send({ action: 'take' }).expect(200);
    await api.post('/api/wallet/demo-credit').set(A(a.token)).send({ amount: 500 });
    const gift = (await api.get('/api/gifts')).body.data.find((g: any) => g.id === 'rose');
    await api.post('/api/gifts/send').set(A(a.token)).send({ recipientId: b.user.id, giftId: gift.id, quantity: 3, roomId: r.id, idempotencyKey: 'live-party-1' }).expect(200);
    const room = (await api.get(`/api/rooms/${r.id}`).set(A(a.token))).body.data;
    assert.equal(room.people.find((p: any) => p.id === b.user.id).giftsReceived, 3);
    assert.equal((await api.get(`/api/users/${b.user.id}/social`).set(A(a.token))).body.data.giftsReceived, 3);
    const seat = (await api.get(`/api/admin/seat-time?roomId=${r.id}`).set(A(admin.token)).expect(200)).body.data;
    assert.ok(seat.some((x: any) => x.userId === b.user.id && x.sittingNow && x.roomTitle === 'Music adda'));
    const gifts = (await api.get('/api/admin/room-gifts').set(A(admin.token)).expect(200)).body.data;
    assert.equal(gifts[0].roomId, r.id); assert.equal(gifts[0].gifts, 3); assert.equal(gifts[0].coins, gift.cost * 3); assert.equal(gifts[0].receivers[0].id, b.user.id);
  } finally { await server.close(); }
});

test('seat report: 5 hours in a row, and breaks are listed', () => {
  const h = 3600000; const t0 = Date.UTC(2026, 0, 1);
  const [cont] = seatReport([{ userId: 'u', roomId: 'r', start: t0, end: t0 + 5 * h + 1000 }]);
  assert.equal(cont.fiveHours, true);
  const [gap] = seatReport([{ userId: 'u', roomId: 'r', start: t0, end: t0 + 3 * h }, { userId: 'u', roomId: 'r', start: t0 + 3 * h + 20 * 60000, end: t0 + 5 * h + 20 * 60000 }]);
  assert.equal(gap.fiveHours, false); assert.equal(gap.breaks.length, 1); assert.equal(gap.breaks[0].minutes, 20); assert.equal(gap.totalMs, 5 * h);
  const state: any = { seatSessions: [] }; const room = { id: 'r', seats: [{ index: 0, userId: 'a' }, { index: 1, userId: null }] };
  trackSeats(state, room, t0); assert.equal(state.seatSessions.length, 1);
  room.seats[0].userId = null; trackSeats(state, room, t0 + h); assert.equal(state.seatSessions[0].end, t0 + h);
});

test('phone sign-up gives a generated password that signs in; voice messages', async () => {
  const { server, api, reg, A } = await setup();
  try {
    const r = (await api.post('/api/auth/phone/register').send({ phone: '+919876543210', name: 'Meera' }).expect(200)).body.data;
    assert.match(r.generatedPassword, /^[A-Za-z0-9]{10}$/); assert.ok(r.token);
    await api.post('/api/auth/phone/register').send({ phone: '+919876543210', name: 'Meera' }).expect(409);
    await api.post('/api/auth/phone/login').send({ phone: '+919876543210', password: 'wrong' }).expect(401);
    const s = (await api.post('/api/auth/phone/login').send({ phone: '+919876543210', password: r.generatedPassword }).expect(200)).body.data;
    assert.equal(s.user.name, 'Meera');
    const prov = (await api.get('/api/auth/providers').expect(200)).body.data; assert.equal(prov.phonePassword, true);
    await api.get('/api/auth/oauth/google/start?redirect=partyapp://auth').expect(prov.google ? 302 : 503);
    const b = await reg('Nikhil');
    const media = (await api.post('/api/media?kind=audio&mime=audio/mp4&name=voice.m4a').set(A(s.token)).set('content-type', 'application/octet-stream').send(Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypM4A '), Buffer.alloc(64)])));
    if (media.status === 200) {
      const msg = (await api.post(`/api/users/${b.user.id}/voice`).set(A(s.token)).send({ mediaId: media.body.data.id, duration: 4.2 }).expect(200)).body.data;
      assert.equal(msg.kind, 'voice'); assert.equal(msg.duration, 4);
    }
    await api.post(`/api/users/${b.user.id}/voice`).set(A(s.token)).send({ mediaId: 'nope' }).expect(400);
  } finally { await server.close(); }
});
