// Security measures taken over from the Bingoor backend:
//  - account lockout after repeated wrong passwords (and the same for room PINs), with a dummy
//    password check for unknown accounts so a wrong number takes as long as a wrong password
//  - a cap on signed-in devices per account
//  - authenticator-app codes (TOTP, RFC 6238) for administrators, with the secret encrypted at rest
import { AsyncLocalStorage } from 'node:async_hooks';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

type Row = Record<string, any>;

/** Wrong passwords in a row before an account is locked, and for how long. Same numbers as Bingoor. */
export const MAX_FAILED_LOGINS = 10;
export const LOCK_MINUTES = 15;
const LOCK_MS = LOCK_MINUTES * 60000;
/** Wrong room PINs in a row before that person is kept out of that room for LOCK_MINUTES. */
export const MAX_PIN_TRIES = 5;
/** Signed-in devices kept per account; signing in on a sixth device signs out the oldest. */
export const MAX_SESSIONS = 5;

export class LockedError extends Error { constructor(public untilMs: number, what = 'account') { super(lockedMessage(untilMs, what)); } }
export const lockedMessage = (untilMs: number, what = 'account') => {
  const minutes = Math.max(1, Math.ceil((untilMs - Date.now()) / 60000));
  return what === 'room'
    ? `Too many wrong PINs. Try this room again in ${minutes} minute${minutes === 1 ? '' : 's'}, or ask the host to invite you.`
    : `Too many wrong passwords. For your safety this account is locked - try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
};

/** Counts failed tries per key (sign-in name with no account, or user+room for PINs). Kept in memory, like Bingoor. */
export function tryCounter(max: number, lockMs = LOCK_MS, limit = 50000) {
  const tries = new Map<string, { count: number; until: number }>();
  return {
    /** Throws LockedError while the key is locked. */
    check(key: string, what?: string) { const e = tries.get(key); if (e && e.count >= max && e.until > Date.now()) throw new LockedError(e.until, what); },
    /** Records a wrong try; throws LockedError when this try reaches the limit. */
    fail(key: string, what?: string) {
      const now = Date.now(); let e = tries.get(key);
      if (!e || e.until <= now) e = { count: 0, until: now + lockMs };
      e.count += 1; if (tries.size >= limit) tries.clear(); tries.set(key, e);
      if (e.count >= max) throw new LockedError(e.until, what);
    },
    clear(key: string) { tries.delete(key); },
  };
}

/**
 * Password check with lockout. After MAX_FAILED_LOGINS wrong tries in a row the account refuses every
 * attempt (even the right password) for LOCK_MINUTES. Unknown names are counted too, so "locked" does
 * not reveal which emails or numbers are registered. Returns true when the password matches.
 */
export function loginGuard(save: () => void, passwordMatches: (p: string, enc: string) => boolean, hashPassword: (p: string) => string) {
  const dummy = hashPassword('party-app-no-such-account');
  const unknown = tryCounter(MAX_FAILED_LOGINS);
  return (u: Row | null | undefined, password: string, key: string): boolean => {
    if (!u || u.disabled || !u.password) { passwordMatches(password, dummy); unknown.check(key); unknown.fail(key); return false; }
    if (u.lockUntil && u.lockUntil > Date.now()) throw new LockedError(u.lockUntil);
    if (u.lockUntil) { delete u.lockUntil; u.failedLogins = 0; }
    if (passwordMatches(password, u.password)) { if (u.failedLogins) { u.failedLogins = 0; save(); } return true; }
    u.failedLogins = (u.failedLogins || 0) + 1;
    if (u.failedLogins >= MAX_FAILED_LOGINS) { u.lockUntil = Date.now() + LOCK_MS; u.failedLogins = 0; save(); throw new LockedError(u.lockUntil); }
    save(); return false;
  };
}

// ---- encrypted secrets (Bingoor's secretBox) ---------------------------------------
/** Encrypts saved secrets (admin authenticator keys) so a database dump alone doesn't leak them. Key comes from ENCRYPTION_SECRET. */
const boxKey = () => createHash('sha256').update('party-app:' + (process.env.ENCRYPTION_SECRET || 'party-app-development-key')).digest();
export const encryptionConfigured = () => (process.env.ENCRYPTION_SECRET || '').length >= 16;
export function seal(plain: string) {
  const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', boxKey(), iv);
  const data = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), data].map(b => b.toString('base64')).join('.');
}
export function open(sealed: string) {
  const [iv, tag, data] = sealed.split('.').map(p => Buffer.from(p, 'base64'));
  const d = createDecipheriv('aes-256-gcm', boxKey(), iv); d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString('utf8');
}

// ---- authenticator codes (Bingoor's totp.ts) ------------------------------------------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; const STEP = 30;
const b32encode = (buf: Buffer) => { let bits = 0, v = 0, out = ''; for (const b of buf) { v = (v << 8) | b; bits += 8; while (bits >= 5) { out += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits > 0) out += B32[(v << (5 - bits)) & 31]; return out; };
const b32decode = (t: string) => { let bits = 0, v = 0; const out: number[] = []; for (const ch of t.toUpperCase().replace(/[^A-Z2-7]/g, '')) { v = (v << 5) | B32.indexOf(ch); bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(out); };
export const newTotpSecret = () => b32encode(randomBytes(20));
export function totpCode(secret: string, step: number) {
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', b32decode(secret)).update(counter).digest(); const o = mac[mac.length - 1] & 15;
  return String((mac.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
export const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP);
/** The time step the code belongs to (one step either side for clock drift), or null. Steps at or before lastUsedStep are refused, so each code works once. */
export function matchTotp(secret: string, code: string, lastUsedStep = -1, now = Date.now()): number | null {
  const typed = String(code || '').replace(/\s/g, ''); if (!/^\d{6}$/.test(typed)) return null;
  const step = currentStep(now);
  for (const s of [step - 1, step, step + 1]) { if (s <= lastUsedStep) continue; if (timingSafeEqual(Buffer.from(totpCode(secret, s)), Buffer.from(typed))) return s; }
  return null;
}
export const otpauthUrl = (secret: string, account: string, issuer = 'Party App Admin') =>
  `otpauth://totp/${encodeURIComponent(`${issuer}:${account}`)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${STEP}`;

/** The session behind the current request, so admin checks can see whether it passed the authenticator step. */
export const requestSession = new AsyncLocalStorage<Row>();
