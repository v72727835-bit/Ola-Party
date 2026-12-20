# Party App

React Native (Expo) social voice rooms app with a TypeScript Node backend.

## Download the latest Android APK

Scan this QR code with your phone, or open the link below. It always points to the newest build.

<img src="docs/apk-download-qr.png" alt="QR code to download the latest Party App APK" width="220">

**[Download party-app.apk](https://github.com/v72727835-bit/Ola-Party/releases/download/latest-apk/party-app.apk)**

The APK is built automatically by GitHub Actions (`.github/workflows/android-apk.yml`) on every push to `main` that changes `apps/mobile`, and can also be started by hand from the Actions tab ("Android APK" → "Run workflow"). When installing, Android may ask you to allow installs from your browser ("Install unknown apps").

## Project layout

- `apps/mobile`: Expo app (Party App)
- `apps/api`: Express + Socket.IO API
- `apps/admin`: admin console (React + Vite)

## Commands

```bash
npm run setup   # install all apps
npm run dev     # run api, mobile and admin
npm run check   # type checks
npm test        # api tests
```

## Credits

Gift art: Google Noto Animated Emoji (CC BY 4.0) and Microsoft Fluent Emoji 3D (MIT). See `apps/mobile/assets/gifts/CREDITS.md`.

## Security (same measures as the Bingoor backend)

- Sign-in: 10 wrong passwords in a row lock the account for 15 minutes (unknown emails and numbers too, so a lock does not reveal who has an account). Sign-in endpoints allow 30 tries per 15 minutes per address (`AUTH_RATE_LIMIT`). Room PINs lock a person out of that room for 15 minutes after 5 wrong tries.
- Sessions: at most 5 signed-in devices per account; Settings → Sign out of all devices. Changing the password signs out the other devices. On phones the session token is kept in the Android Keystore / iOS Keychain (`expo-secure-store`).
- Administrators: Admin console → Security turns on an authenticator-app code (TOTP) for sign-in. Admin pages then refuse sessions that did not give a code.
- API server env: set `ENCRYPTION_SECRET` (16+ random characters) so authenticator keys are encrypted with your own key, and keep `TRUST_PROXY=1` on Render so rate limits see each visitor's real address.
