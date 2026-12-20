// Authenticator-app sign-in step for administrators (as in the Bingoor admin panel).
// Turn on: setup (QR + key) -> enable with a code. After that /auth/login needs `otp`, and admin
// pages refuse sessions that did not give a code (for example a phone or Google sign-in).
import qrcode from 'qrcode-generator';
import { z } from 'zod';
import { matchTotp, newTotpSecret, open, otpauthUrl, requestSession, seal } from './security.js';

type Row = Record<string, any>;

export function qrSvg(text: string, size = 200) {
  const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
  const n = qr.getModuleCount(); const rects: string[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) rects.push(`<rect x="${c}" y="${r}" width="1" height="1"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${n + 4} ${n + 4}" width="${size}" height="${size}" shape-rendering="crispEdges" fill="#000"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/>${rects.join('')}</svg>`;
}

export function registerAdmin2fa(ctx: Row) {
  const { route, save, fail, admin, checkPassword } = ctx;
  const codeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code') });

  route('get', '/admin/2fa', (_: any, u: Row) => { admin(u); return { enabled: !!u.twoFactorSecret, encrypted: (process.env.ENCRYPTION_SECRET || '').length >= 16 }; });
  route('post', '/admin/2fa/setup', (_: any, u: Row) => {
    admin(u); if (u.twoFactorSecret) fail(409, 'ALREADY_ON', 'The authenticator step is already on');
    const secret = newTotpSecret(); u.twoFactorPending = seal(secret); save();
    const url = otpauthUrl(secret, u.email || u.name);
    return { secret, otpauthUrl: url, qrSvg: qrSvg(url) };
  });
  route('post', '/admin/2fa/enable', (req: any, u: Row) => {
    admin(u); const { code } = codeSchema.parse(req.body);
    if (!u.twoFactorPending) fail(400, 'NO_SETUP', 'Start the setup first');
    const secret = open(u.twoFactorPending); const step = matchTotp(secret, code);
    if (step === null) fail(400, 'INVALID_OTP', 'That code is wrong or has expired. Try the newest code.');
    u.twoFactorSecret = seal(secret); u.twoFactorLastStep = step; delete u.twoFactorPending;
    const session = requestSession.getStore(); if (session) session.mfa = true; // this console stays signed in
    save(); return { enabled: true };
  });
  route('post', '/admin/2fa/disable', (req: any, u: Row) => {
    admin(u); const b = z.object({ code: z.string().trim(), password: z.string().max(128) }).parse(req.body);
    if (!u.twoFactorSecret) return { enabled: false };
    if (!checkPassword(u, b.password, 'id:' + u.id)) fail(403, 'INVALID_PASSWORD', 'Password is incorrect');
    const step = matchTotp(open(u.twoFactorSecret), b.code, u.twoFactorLastStep ?? -1);
    if (step === null) fail(400, 'INVALID_OTP', 'That code is wrong or has expired. Try the newest code.');
    delete u.twoFactorSecret; delete u.twoFactorLastStep; save(); return { enabled: false };
  });
}
