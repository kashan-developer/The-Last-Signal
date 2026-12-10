# Testing

| Command | What it runs |
|---|---|
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm test` | Vitest unit tests (`tests/unit`) — save/migration/corruption, conditions, missions, endings, ad caps & reward verification, puzzle logic & **solvability of every circuit layout**, settings, and a **story-wiring audit** (every objective flag/item/evidence/dialogue/sound referenced is actually provided by a level) |
| `npm run test:e2e` | Playwright (`tests/e2e`) against `vite --mode e2e`: boot/menu, UI new-game flow, interactions + inventory + mission progression, movement input, pause + save across reload, simulated rewarded ad |
| `node scripts/validate-release-config.mjs --mode=test|production` | release configuration guard |

E2E runs real WebGL. In CI and in this container that is software rendering (SwiftShader), roughly 1 fps, so the
specs use the low preset and long timeouts. Ads in E2E use `SimulatedAdProvider` — no network ad requests.

Results of the runs performed during development are recorded in IMPLEMENTATION_STATUS.md.
