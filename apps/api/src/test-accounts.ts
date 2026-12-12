// Test accounts for QA: listed in TEST_ACCOUNTS ("email:password,email2:password2").
// They are created (or their password reset) when the API starts, and their coins and
// diamonds are topped up on every request, so testers never run out.
type Row = Record<string, any>;

export const TESTER_BALANCE = 999_999_999;
/** Top up once the balance falls under this, so spending still shows on screen for a while. */
export const TESTER_REFILL_BELOW = 100_000_000;
/** High enough for Privilege gifts (level 41). */
export const TESTER_LEVEL = 50;

export function parseTestAccounts(raw = process.env.TEST_ACCOUNTS || '') {
  return raw.split(',').map(s => s.trim()).filter(Boolean).flatMap(entry => {
    const i = entry.indexOf(':');
    const email = entry.slice(0, i).trim().toLowerCase(), password = entry.slice(i + 1);
    return i > 0 && email.includes('@') && password.length >= 8 ? [{ email, password }] : [];
  });
}

/** Returns true when the balance changed. */
export function topUpTester(u: Row) {
  if (!u?.tester) return false;
  let changed = false;
  if ((u.coins || 0) < TESTER_REFILL_BELOW) { u.coins = TESTER_BALANCE; changed = true; }
  if ((u.diamonds || 0) < TESTER_REFILL_BELOW) { u.diamonds = TESTER_BALANCE; changed = true; }
  if ((u.level || 1) < TESTER_LEVEL) { u.level = TESTER_LEVEL; u.xp = Math.max(u.xp || 0, 40 * (TESTER_LEVEL - 1) ** 2); changed = true; }
  return changed;
}

export function ensureTestAccounts(state: Row, ctx: { uid: () => string; hashPassword: (p: string) => string; passwordMatches: (p: string, h: string) => boolean }) {
  const accounts = parseTestAccounts();
  const emails = new Set(accounts.map(a => a.email));
  // An email removed from TEST_ACCOUNTS stops being a tester (its balance is left as it is).
  for (const u of state.users) if (u.tester && !emails.has(u.email)) u.tester = false;
  for (const a of accounts) {
    let u = state.users.find((x: Row) => x.email === a.email);
    if (!u) {
      u = { id: ctx.uid(), name: 'Test ' + a.email.split('@')[0].slice(0, 20), email: a.email, password: '', avatar: '', photo: '', level: 1, bio: 'Test account', country: 'IN', followers: [], following: [], blocked: [], coins: 0, diamonds: 0, vip: false, role: 'user', demo: false };
      state.users.push(u);
    }
    if (!u.password || !ctx.passwordMatches(a.password, u.password)) u.password = ctx.hashPassword(a.password);
    u.tester = true; u.disabled = false;
    topUpTester(u);
  }
  return accounts.length;
}
