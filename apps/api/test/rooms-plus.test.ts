import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { AUTO_DELETE_MS, shortIdOf } from '../src/rooms-plus.js';
import { currentStep, totpCode } from '../src/security.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const setup = async () => {
  const server = createApp({ dataFile: join(mkdtempSync(join(tmpdir(), 'party-plus-')), 'state.json'), demo: true }); const api = request(server.app);
  const reg = async (name: string) => (await api.post('/api/auth/register').send({ name, email: name.toLowerCase() + '@x.dev', password: 'test-pass-123' }).expect(200)).body.data;
  const A = (t: string) => ({ Authorization: 'Bearer ' + t });
  const follow = async (a: any, b: any) => { await api.post(`/api/users/${b.user.id}/follow`).set(A(a.token)).expect(200); await api.post(`/api/users/${a.user.id}/follow`).set(A(b.token)).expect(200); };
  return { server, api, reg, A, follow };
};

test('39: host invites a member to a locked seat; nobody else can take it', async () => {
  const { server, api, reg, A } = await setup();
  try {
    const host = await reg('Hema'), guest = await reg('Gopal'), other = await reg('Omar');
    const r = (await api.post('/api/rooms').set(A(host.token)).send({ title: 'Locked seats' }).expect(200)).body.data;
    for (const p of [guest, other]) await api.post(`/api/rooms/${r.id}/join`).set(A(p.token)).send({}).expect(200);
    await api.post(`/api/rooms/${r.id}/seats/3`).set(A(host.token)).send({ action: 'lock' }).expect(200);
    await api.post(`/api/rooms/${r.id}/seats/3/invite`).set(A(host.token)).send({ userId: guest.user.id }).expect(200);
    await api.post(`/api/rooms/${r.id}/seats/3`).set(A(other.token)).send({ action: 'take' }).expect(409);
    const after = (await api.post(`/api/rooms/${r.id}/seats/3`).set(A(guest.token)).send({ action: 'take' }).expect(200)).body.data;
    assert.equal(after.seats[3].userId, guest.user.id); assert.equal(after.seats[3].locked, true);
  } finally { await server.close(); }
});

test('40: locked room lets in the PIN holder and invited people only; wrong PINs lock the guesser out', async () => {
  const { server, api, reg, A, follow } = await setup();
  try {
    const host = await reg('Hari'), friend = await reg('Farah'), stranger = await reg('Sunil');
    await follow(host, friend);
    const r = (await api.post('/api/rooms').set(A(host.token)).send({ title: 'Private' }).expect(200)).body.data;
    await api.patch(`/api/rooms/${r.id}`).set(A(host.token)).send({ password: 'abcd' }).expect(400);
    await api.patch(`/api/rooms/${r.id}`).set(A(host.token)).send({ locked: true, password: '4321' }).expect(200);
    assert.equal((await api.post(`/api/rooms/${r.id}/join`).set(A(stranger.token)).send({}).expect(403)).body.error.code, 'ROOM_LOCKED');
    await api.post(`/api/rooms/${r.id}/invite`).set(A(host.token)).send({ userIds: [friend.user.id] }).expect(200);
    await api.post(`/api/rooms/${r.id}/join`).set(A(friend.token)).send({}).expect(200);
    for (let i = 0; i < 4; i++) assert.equal((await api.post(`/api/rooms/${r.id}/join`).set(A(stranger.token)).send({ password: '000' + i }).expect(403)).body.error.code, 'WRONG_PIN');
    assert.equal((await api.post(`/api/rooms/${r.id}/join`).set(A(stranger.token)).send({ password: '9999' }).expect(429)).body.error.code, 'LOCKED');
    await api.post(`/api/rooms/${r.id}/join`).set(A(stranger.token)).send({ password: '4321' }).expect(429);
  } finally { await server.close(); }
});

test('41: search finds a user by the profile ID and rooms by room ID, with their menu', async () => {
  const { server, api, reg, A } = await setup();
  try {
    const a = await reg('Anil'), b = await reg('Bina');
    const live = (await api.post('/api/rooms').set(A(b.token)).send({ title: 'Bina live', mode: 'live' }).expect(200)).body.data;
    const sid = shortIdOf(b.user.id); assert.equal(b.user.shortId, sid);
    const found = (await api.get('/api/search?q=' + sid).set(A(a.token)).expect(200)).body.data;
    assert.equal(found.users[0].id, b.user.id);
    const rooms = (await api.get('/api/search?q=' + live.code).set(A(a.token)).expect(200)).body.data.rooms;
    assert.equal(rooms[0].id, live.id); assert.equal(rooms[0].sector, 'live');
  } finally { await server.close(); }
});

test('46: up to 6 admins; admins sit on the first seat, others cannot; only the host deletes the room', async () => {
  const { server, api, reg, A } = await setup();
  try {
    const host = await reg('Hostess'); const people = []; for (let i = 0; i < 8; i++) people.push(await reg('Member' + i));
    const r = (await api.post('/api/rooms').set(A(host.token)).send({ title: 'Admins' }).expect(200)).body.data;
    for (const p of people) await api.post(`/api/rooms/${r.id}/join`).set(A(p.token)).send({}).expect(200);
    for (let i = 0; i < 6; i++) await api.post(`/api/rooms/${r.id}/admins`).set(A(host.token)).send({ userId: people[i].user.id, admin: true }).expect(200);
    assert.equal((await api.post(`/api/rooms/${r.id}/admins`).set(A(host.token)).send({ userId: people[6].user.id, admin: true }).expect(409)).body.error.code, 'ADMIN_LIMIT');
    await api.post(`/api/rooms/${r.id}/seats/0`).set(A(host.token)).send({ action: 'leave' }).expect(200);
    assert.equal((await api.post(`/api/rooms/${r.id}/seats/0`).set(A(people[7].token)).send({ action: 'take' }).expect(403)).body.error.code, 'HOST_SEAT');
    await api.post(`/api/rooms/${r.id}/seats/0`).set(A(people[0].token)).send({ action: 'take' }).expect(200);
    await api.delete(`/api/rooms/${r.id}`).set(A(people[0].token)).expect(403);
    await api.delete(`/api/rooms/${r.id}`).set(A(host.token)).expect(200);
    await api.get(`/api/rooms/${r.id}`).set(A(host.token)).expect(404);
  } finally { await server.close(); }
});

test('3, 47: room photo, room background and seat count', async () => {
  const { server, api, reg, A } = await setup();
  try {
    const host = await reg('Pooja');
    const r = (await api.post('/api/rooms').set(A(host.token)).send({ title: 'Pictures' }).expect(200)).body.data;
    const withCover = (await api.post(`/api/rooms/${r.id}/cover`).set(A(host.token)).send({ data: PNG }).expect(200)).body.data;
    assert.match(withCover.cover, /^\/api\/room-images\//);
    const img = await api.get(withCover.cover.split('?')[0]).expect(200); assert.equal(img.headers['content-type'], 'image/png');
    const withBg = (await api.post(`/api/rooms/${r.id}/background`).set(A(host.token)).send({ data: PNG }).expect(200)).body.data;
    assert.match(withBg.background, /background/);
    await api.post(`/api/rooms/${r.id}/seat-count`).set(A(host.token)).send({ count: 7 }).expect(400);
    assert.equal((await api.post(`/api/rooms/${r.id}/seat-count`).set(A(host.token)).send({ count: 8 }).expect(200)).body.data.seats.length, 8);
  } finally { await server.close(); }
});

test('4: one room per menu, and a room with no host on the first seat for 48 hours closes', async () => {
  const { server, api, reg, A } = await setup();
  try {
    const u = await reg('Ravi');
    const party = (await api.post('/api/rooms').set(A(u.token)).send({ title: 'Party one' }).expect(200)).body.data;
    assert.equal((await api.post('/api/rooms').set(A(u.token)).send({ title: 'Party two' }).expect(409)).body.error.code, 'ROOM_LIMIT');
    await api.post('/api/rooms').set(A(u.token)).send({ title: 'Video', mode: 'video' }).expect(200);
    await api.post('/api/rooms').set(A(u.token)).send({ title: 'Game', category: 'Gaming' }).expect(200);
    await api.post('/api/rooms').set(A(u.token)).send({ title: 'Live', mode: 'live' }).expect(200);
    assert.equal((await api.get('/api/me/rooms').set(A(u.token))).body.data.length, 4);
    await api.post(`/api/rooms/${party.id}/seats/0`).set(A(u.token)).send({ action: 'leave' }).expect(200);
    const realNow = Date.now; Date.now = () => realNow() + AUTO_DELETE_MS + 60000;
    try { (server as any).sweepRooms(); } finally { Date.now = realNow; }
    const left = (await api.get('/api/me/rooms').set(A(u.token))).body.data;
    assert.equal(left.some((x: any) => x.id === party.id), false);
  } finally { await server.close(); }
});

test('43: Customer Care chat, both ways, with unread count and notification', async () => {
  const { server, api, reg, A } = await setup();
  try {
    const u = await reg('Kiran');
    const adminToken = (await api.post('/api/auth/admin-demo').send({}).expect(200)).body.data.token;
    await api.post('/api/me/support').set(A(u.token)).send({ text: 'My coins did not arrive' }).expect(200);
    const threads = (await api.get('/api/admin/support').set(A(adminToken)).expect(200)).body.data;
    assert.equal(threads[0].user.id, u.user.id); assert.equal(threads[0].unread, 1);
    await api.post(`/api/admin/support/${u.user.id}`).set(A(adminToken)).send({ text: 'We are checking it now.' }).expect(200);
    const mine = (await api.get('/api/me/support').set(A(u.token))).body.data;
    assert.equal(mine.unread, 1); assert.equal(mine.messages.at(-1).from, 'staff');
    assert.ok((await api.get('/api/me/notifications').set(A(u.token))).body.data.some((n: any) => n.type === 'support'));
    await api.post('/api/me/support/read').set(A(u.token)).expect(200);
    assert.equal((await api.get('/api/me/support').set(A(u.token))).body.data.unread, 0);
    await api.get('/api/admin/support').set(A(u.token)).expect(403);
  } finally { await server.close(); }
});

test('security: 10 wrong passwords lock the account for 15 minutes; unknown emails lock the same way', async () => {
  const { server, api, reg } = await setup();
  try {
    await reg('Lata');
    for (let i = 0; i < 9; i++) await api.post('/api/auth/login').send({ email: 'lata@x.dev', password: 'wrong-' + i }).expect(401);
    assert.equal((await api.post('/api/auth/login').send({ email: 'lata@x.dev', password: 'wrong-x' }).expect(429)).body.error.code, 'LOCKED');
    await api.post('/api/auth/login').send({ email: 'lata@x.dev', password: 'test-pass-123' }).expect(429);
    for (let i = 0; i < 9; i++) await api.post('/api/auth/login').send({ email: 'nobody@x.dev', password: 'x' + i }).expect(401);
    await api.post('/api/auth/login').send({ email: 'nobody@x.dev', password: 'y' }).expect(429);
  } finally { await server.close(); }
});

test('security: at most 5 signed-in devices; sign out everywhere', async () => {
  const { server, api, reg, A } = await setup();
  try {
    const first = await reg('Meena'); const tokens = [first.token];
    for (let i = 0; i < 5; i++) tokens.push((await api.post('/api/auth/login').send({ email: 'meena@x.dev', password: 'test-pass-123' }).expect(200)).body.data.token);
    await api.get('/api/me').set(A(tokens[0])).expect(401);
    await api.get('/api/me').set(A(tokens[5])).expect(200);
    await api.post('/api/auth/logout-all').set(A(tokens[5])).expect(200);
    await api.get('/api/me').set(A(tokens[4])).expect(401);
  } finally { await server.close(); }
});

test('security: admin authenticator step', async () => {
  const prev = process.env.ADMIN_EMAILS; process.env.ADMIN_EMAILS = 'boss@x.dev';
  const { server, api, reg, A } = await setup();
  try {
    const boss = await reg('Boss');
    const setupRes = (await api.post('/api/admin/2fa/setup').set(A(boss.token)).expect(200)).body.data;
    assert.match(setupRes.qrSvg, /^<svg/); assert.match(setupRes.otpauthUrl, /^otpauth:\/\/totp\//);
    await api.post('/api/admin/2fa/enable').set(A(boss.token)).send({ code: totpCode(setupRes.secret, currentStep()) }).expect(200);
    await api.get('/api/admin/stats').set(A(boss.token)).expect(200); // this console stays signed in
    assert.equal((await api.post('/api/auth/login').send({ email: 'boss@x.dev', password: 'test-pass-123' }).expect(401)).body.error.code, 'OTP_REQUIRED');
    await api.post('/api/auth/login').send({ email: 'boss@x.dev', password: 'test-pass-123', otp: '000000' }).expect(401);
    const noCode = await api.post('/api/auth/login').send({ email: 'boss@x.dev', password: 'test-pass-123', otp: totpCode(setupRes.secret, currentStep() + 1) }).expect(200);
    await api.get('/api/admin/stats').set(A(noCode.body.data.token)).expect(200);
  } finally { await server.close(); if (prev === undefined) delete process.env.ADMIN_EMAILS; else process.env.ADMIN_EMAILS = prev; }
});
