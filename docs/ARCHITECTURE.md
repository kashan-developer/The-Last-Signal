# Architecture

```
src/
  main.ts                 entry: WebGL2 check → Game.boot → splash → menu
  engine/Game.ts          orchestrator: engine, services, chapter lifecycle, vitals, pause, ads hooks
  engine/World.ts         per-chapter runtime + level toolkit (place, door, pickup, document, trigger, hazard, puzzleStation, lights, sounds)
  engine/GameState.ts     run state mutations (flags, inventory, evidence, health, battery) with events
  scenes/chapter1..5.ts   level modules (ChapterModule: build, spawn, onStart, radioAction …)
  scenes/common.ts        shared builders: storm, car, corridors/rooms, sparks, steam, signs, lights
  scenes/MenuScene.ts     live 3D main-menu backdrop
  environments/           Terrain (analytic heightfield), Vegetation (procedural conifers, thin instances),
                          Buildings (walls with real openings), AssetLibrary (glTF containers, instancing), Atmosphere
  rendering/              GraphicsManager (pipeline, grades, adaptive resolution), Materials (PBR from Poly Haven maps)
  player/                 first-person capsule controller (walk/sprint/crouch/jump, stamina, flashlight, footsteps)
  input/                  keyboard/mouse, touch (MobileControls), gamepad → actions
  interaction/            centre-ray interaction + highlight
  dialogue/ cinematics/   subtitles, choices, history; spline camera cinematics with skip
  missions/               data-driven Conditions + MissionManager
  puzzles/                Frequency, Circuit, Keypad, Terminal, Generator, EvidenceMatch (+ layouts with tested solutions)
  story/                  missions, dialogue, endings (data)
  audio/                  AudioManager (WebAudio buses, spatial, ducking, pause on background)
  storage/                SaveManager (checksum, backup, migrations, IndexedDB mirror), Settings
  monetization/           AdManager + providers, PurchaseManager
  analytics/ achievements/ ui/ config/ utils/
```

**Data flow.** Level code changes state only through `GameState` (flags/items/evidence). `MissionManager`
re-evaluates declarative `Condition`s on every state event; objectives and endings are therefore driven purely by
what the player did. Everything persists through flags (`picked:<id>`, `door:<id>`, `puzzle:<id>`, `trigger:<id>`,
`mission:<id>`), so reloading a chapter reconstructs the world exactly.

**Chapter lifecycle.** `Game.loadChapter` disposes the previous scene, creates a `World`, preloads audio/models,
calls `mod.build`, sets up shadows and post-processing, spawns at the checkpoint (or `mod.spawn`), then `onStart`.

**Testing hooks.** In `vite --mode e2e` (and dev) `window.__TLS__` exposes the Game; production builds don't.
