// Checks the deployed API end to end: health, register, login, profile,
// rooms, wallet, logout, then deletes the test account.
// Usage: node scripts/smoke-live.mjs [https://ola-party.onrender.com/api]
import { randomBytes } from 'node:crypto';

const base = (process.argv[2] || process.env.API_URL || 'https://ola-party.onrender.com/api').replace(/\/$/, '');
const call = async (method, path, { token, body } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(90_000),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, data: json.data, error: json.error };
};
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`); if (!ok) failed++; };

const health = await call('GET', '/health');
check('health', health.status === 200, JSON.stringify(health.data));
check('storage is MongoDB', health.data?.storage === 'mongodb');

const email = `smoke-${Date.now()}@example.invalid`;
const password = randomBytes(12).toString('base64url');
const reg = await call('POST', '/auth/register', { body: { name: 'Smoke Test', email, password } });
check('register', reg.status === 200 && !!reg.data?.token, reg.error?.message || '');
check('register same email again is refused', (await call('POST', '/auth/register', { body: { name: 'Smoke Test', email, password } })).status === 409);
check('login with wrong password is refused', (await call('POST', '/auth/login', { body: { email, password: password + 'x' } })).status === 401);
const login = await call('POST', '/auth/login', { body: { email, password } });
check('login', login.status === 200 && !!login.data?.token, login.error?.message || '');
const token = login.data?.token;
const me = await call('GET', '/me', { token });
check('profile', me.status === 200 && me.data?.email === email);
check('profile update', (await call('PATCH', '/me', { token, body: { bio: 'smoke test' } })).status === 200);
const rooms = await call('GET', '/rooms', { token });
check('room list', rooms.status === 200 && Array.isArray(rooms.data), `${rooms.data?.length ?? 0} rooms`);
const wallet = await call('GET', '/wallet', { token });
check('wallet', wallet.status === 200 && typeof wallet.data?.coins === 'number', `coins ${wallet.data?.coins}`);
check('logout', (await call('POST', '/auth/logout', { token, body: {} })).status === 200);
check('old token stops working', (await call('GET', '/me', { token })).status === 401);
const again = await call('POST', '/auth/login', { body: { email, password } });
check('login again', again.status === 200);
check('delete test account', (await call('DELETE', '/me', { token: again.data?.token, body: { password } })).status === 200);

console.log(failed ? `${failed} check(s) failed` : 'All checks passed');
process.exit(failed ? 1 : 0);
