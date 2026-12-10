# The Last Signal

A first-person cinematic mystery/survival game built with **Babylon.js + TypeScript + Vite**, packaged for
**Android with Capacitor**.

> A storm. A dead radio band that suddenly speaks. A village where everyone vanished on the same night.
> Five chapters, three endings, and a transmission that must never reach the outside world.

## Quick start
```bash
npm ci
```
```bash
npm run dev
```
Open http://localhost:5173. Controls: WASD move · mouse look · Shift sprint · Space jump · C crouch · E interact ·
F flashlight · R replace battery · H use medkit · I inventory · J journal · Tab objectives · Esc pause.
Touch: left-side floating joystick, right-side look, on-screen buttons. Gamepads are supported.

## Scripts
| | |
|---|---|
| `npm run build` | typecheck + production web build (`dist/`) |
| `npm test` / `npm run test:e2e` | Vitest unit tests / Playwright E2E |
| `npm run assets:fetch` | re-download CC0 assets from Poly Haven + regenerate the asset manifest |
| `npm run assets:audio` | regenerate the original synthesized audio |
| `node scripts/validate-release-config.mjs --mode=production` | release guard |
| `npm run store:graphics` | Play screenshots, 512 icon and feature graphic captured from the running game (needs `npx vite --mode e2e --port 5173`) |
| `npm run android:icons` | Android launcher icons + splash from the branding SVGs |
| `npx cap sync android` | copy the web build into the Android project (Node 24+) |

Dev-only Asset Manager (preview/replace models, textures and sounds): `npm run dev`, then open
http://localhost:5173/dev/asset-manager.html — it is not part of production builds.

## Story
Adam Carter drives through a mountain storm after a distress call on a band that has been silent for months.
Chapter 1 *The Arrival* (forest road, ranger post, cabin) → 2 *The Empty Village* (Hollow Pines, generator,
relay station) → 3 *Below the Surface* (Project Echo service level, survivor Tomas) → 4 *The Truth* (labs, Dr.
Lena Moreau, the Sleep Ward) → 5 *The Last Transmission* (the tower). Endings: **Rescue**, **Escape**, **Truth** —
decided by what you released, preserved, proved and who you trusted.

## Documentation
- [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) — what is done, verified, placeholder, and next steps
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/TESTING.md](docs/TESTING.md) · [docs/ASSET_LICENSES.md](docs/ASSET_LICENSES.md) · [docs/ASSET_REPLACEMENT.md](docs/ASSET_REPLACEMENT.md)
- [docs/ANDROID_BUILD.md](docs/ANDROID_BUILD.md) · [docs/PLAY_STORE_PUBLISHING.md](docs/PLAY_STORE_PUBLISHING.md) · [docs/ADMOB_SETUP.md](docs/ADMOB_SETUP.md) · [docs/IAP_SETUP.md](docs/IAP_SETUP.md)
- [docs/REVENUE_GUIDE.md](docs/REVENUE_GUIDE.md) · [docs/PAYMENTS_PAKISTAN.md](docs/PAYMENTS_PAKISTAN.md) · [docs/PRIVACY_AND_COMPLIANCE.md](docs/PRIVACY_AND_COMPLIANCE.md) · [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) · [docs/PERFORMANCE.md](docs/PERFORMANCE.md)

## Licensing
Code: all rights reserved by the project owner unless you choose a licence. Third-party assets are CC0 (Poly Haven);
audio, procedural geometry and branding are original. See docs/ASSET_LICENSES.md.
