import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
test('ADMIN_EMAILS grants the admin role on register and login', async () => {
  process.env.ADMIN_EMAILS = ' Boss@Test.dev , other@test.dev';
  const dir = mkdtempSync(join(tmpdir(), 'party-admin-')); const server = createApp({ dataFile: join(dir, 'state.json'), demo: false }); const api = request(server.app);
  try {
    const boss = (await api.post('/api/auth/register').send({ name: 'Boss', email: 'boss@test.dev', password: 'boss-pass-123' })).body.data;
    assert.equal(boss.user.role, 'admin');
    await api.get('/api/admin/stats').set({ Authorization: 'Bearer ' + boss.token }).expect(200);
    const user = (await api.post('/api/auth/register').send({ name: 'Plain', email: 'plain@test.dev', password: 'plain-pass-123' })).body.data;
    assert.equal(user.user.role, 'user');
    await api.get('/api/admin/stats').set({ Authorization: 'Bearer ' + user.token }).expect(403);
  } finally { delete process.env.ADMIN_EMAILS; await server.close(); }
});
