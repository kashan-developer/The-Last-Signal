# CLAUDE.md — working on The Last Signal

- Stack: Babylon.js 9 + TypeScript (strict) + Vite 8; Capacitor 9 Android (CLI needs Node ≥ 24: `npx -y node@24 node_modules/@capacitor/cli/bin/capacitor sync android` if the system Node is older).
- Verify before claiming: `npm run typecheck`, `npm test`, `npm run build`; E2E `npm run test:e2e` (slow under software GL).
- Levels live in `src/scenes/chapterN.ts` and use the `World` toolkit (`src/engine/World.ts`). Change game state only through `GameState`; missions/endings are declarative in `src/story/`. `tests/unit/story.test.ts` fails if you reference a flag/item/evidence/dialogue/sound no level provides — keep it green.
- Assets are referenced by key (`src/config/assets.ts`, `src/config/audio.json`). Only add assets with a verified licence and record it (scripts/fetch-assets.mjs → manifest → `node scripts/write-asset-licenses.mjs`).
- Never commit keystores, passwords, service-account JSON, `.env*` or real ad ids. Ads stay on Google test ids unless `VITE_ADS_TEST_MODE=false` with real ids (release guard enforces this). Never click live ads; E2E uses the simulated provider.
- Circuit puzzle layouts must have a tested solution in `src/puzzles/layouts.ts`.
- Debug in dev/e2e via `window.__TLS__` (the Game). Production builds don't expose it.
- Keep IMPLEMENTATION_STATUS.md honest: list what was actually run and its result.
