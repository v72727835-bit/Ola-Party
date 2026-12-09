import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { MongoClient } from 'mongodb';
import { createApp } from '../src/app.js';
import { openMongoStore } from '../src/store.js';

// Runs only where a MongoDB server is available (CI starts one).
const uri = process.env.MONGODB_TEST_URI;

test('accounts, rooms, posts and wallets survive a restart when stored in MongoDB', { skip: !uri && 'MONGODB_TEST_URI not set' }, async () => {
  const dbName = 'party_test_' + randomBytes(4).toString('hex');
  const boot = async () => {
    const store = await openMongoStore(uri!, dbName);
    const server = createApp({ initialState: store.state, persist: store.schedule, onClose: store.close, demo: true });
    return { store, server, api: request(server.app) };
  };
  const auth = (token: string) => ({ Authorization: 'Bearer ' + token });
  try {
    let { store, server, api } = await boot();
    assert.equal(store.state, null, 'a new database starts empty and is seeded');
    assert.equal((await api.get('/api/health')).body.data.storage, 'mongodb');
    const a = (await api.post('/api/auth/register').send({ name: 'Asha', email: 'asha@test.dev', password: 'test-pass-123' }).expect(200)).body.data;
    const b = (await api.post('/api/auth/register').send({ name: 'Ravi', email: 'ravi@test.dev', password: 'test-pass-123' }).expect(200)).body.data;
    await api.post('/api/auth/register').send({ name: 'Asha', email: 'asha@test.dev', password: 'test-pass-123' }).expect(409);
    const room = (await api.post('/api/rooms').set(auth(a.token)).send({ title: 'Mongo room' }).expect(200)).body.data;
    await api.post(`/api/rooms/${room.id}/join`).set(auth(b.token)).send({}).expect(200);
    await api.post('/api/wallet/demo-credit').set(auth(a.token)).send({ amount: 100 }).expect(200);
    await api.post('/api/gifts/send').set(auth(a.token)).send({ recipientId: b.user.id, giftId: 'rose', quantity: 2, idempotencyKey: 'mongo-key-1' }).expect(200);
    const coins = (await api.get('/api/wallet').set(auth(a.token))).body.data.coins;
    await server.close();

    // One document per user, sessions keyed by token hash.
    const client = await MongoClient.connect(uri!);
    const users = await client.db(dbName).collection('users').find({ email: { $in: ['asha@test.dev', 'ravi@test.dev'] } }).toArray();
    assert.equal(users.length, 2);
    assert.ok(users.every(u => !String(u.password).includes('test-pass')), 'passwords are hashed');
    await client.close();

    ({ store, server, api } = await boot());
    assert.ok(store.state, 'state loads back from MongoDB');
    await api.get('/api/me').set(auth(a.token)).expect(200);
    const login = (await api.post('/api/auth/login').send({ email: 'asha@test.dev', password: 'test-pass-123' }).expect(200)).body.data;
    assert.equal((await api.get('/api/wallet').set(auth(login.token))).body.data.coins, coins);
    assert.equal((await api.get('/api/wallet').set(auth(b.token))).body.data.diamonds, 20);
    const rooms = (await api.get('/api/rooms').set(auth(login.token))).body.data;
    assert.ok(JSON.stringify(rooms).includes('Mongo room'));
    await api.post('/api/auth/logout').set(auth(b.token)).send({}).expect(200);
    await server.close();

    ({ store, server, api } = await boot());
    await api.get('/api/me').set(auth(b.token)).expect(401);
    await server.close();
  } finally {
    const client = await MongoClient.connect(uri!);
    await client.db(dbName).dropDatabase();
    await client.close();
  }
});
