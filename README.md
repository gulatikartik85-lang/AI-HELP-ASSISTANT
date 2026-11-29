# AI Help Assistant

Full-stack app: Node/Express backend (SQLite DB, JWT login, AI proxy, admin API) + installable web app (PWA).
Your AI API key stays on the server, never in the browser.

## Run locally
1. Install Node 18+.
2. `cp .env.example .env` and fill in `ANTHROPIC_API_KEY`, a long random `JWT_SECRET`, and `ADMIN_EMAIL`.
3. `npm install && npm start` -> open http://localhost:3000
4. Sign up with the ADMIN_EMAIL address -> Profile shows the Admin panel (analytics, ban users, notice banner, ads on/off).

## Publish free (no Play Store)
- Deploy this folder to a free Node host (Render, Railway or Fly.io free tiers). Set the same variables from `.env`.
  Note: free hosts may reset the disk. Use a persistent disk and set `DB_FILE` to it, or the SQLite data is lost on redeploy.
- Android install: open your site in Chrome -> menu -> "Install app" / "Add to Home screen". It then works like an app.
- Optional APK without Play Store: wrap your live URL with PWABuilder.com and share the APK directly.

## Ads
Put your AdSense publisher id in `ADSENSE_ID` (`ca-pub-...`) after AdSense approves your site. Ads show as one banner only, and the admin can switch them off.
Native, interstitial and rewarded ads are AdMob (Android native app) formats and do not exist for websites.

## What is in this build
Working: login/register, delete account, AI chat with follow-ups, 32 AI tools (study, writing, daily life, creative, translator, image solver/description/OCR), voice input, history with save/delete, copy/share, dark mode, calculator, word counter, password generator, unit converter, image compressor, notes, help, privacy page, admin panel, rate limiting.
Not in this build (needs extra services or a native app): Google login (add Firebase Auth), AI image generation, background remover, image enhancement, PDF tools, QR generator, AdMob formats, real-time voice translation.
Edit the privacy page with your real contact email before going public.
