#!/usr/bin/env node
/**
 * Produces Play Store graphics from the REAL game (no mock-ups):
 *   publishing-assets/screenshots/*.png  — in-game captures (1920×1080) of each chapter
 *   publishing-assets/icon-512.png       — from public/assets/images/branding/icon.svg
 *   publishing-assets/feature-graphic-1024x500.png — a real screenshot + the logo
 * Requires a running dev server in e2e mode:  npx vite --mode e2e --port 5173
 * Usage: node scripts/capture-store-assets.mjs [--preset=medium] [--url=http://localhost:5173/] [--graphics-only] [--only=02,06]
 * Uses Playwright's Chromium; ImageMagick (`convert`) for the icon/feature graphic.
 */
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { svgToPngs } from './lib/svg-png.mjs';
import { execFileSync } from 'node:child_process';

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const URL_ = arg('url', 'http://localhost:5173/'); const preset = arg('preset', 'medium');
const OUT = 'publishing-assets'; mkdirSync(`${OUT}/screenshots`, { recursive: true });

// chapter, flags, [x, dy, z, yaw, pitch], name, flashlight
const SHOTS = [
  [1, { car_exited: true }, [0.5, 1.5, -8, 0, 0.05], '01-storm-road', true],
  [1, { car_exited: true }, [-14, 0.3, 102, -0.9, 0.02], '02-cabin', true],
  [2, { power_on: true }, [0.5, 0.2, 60, 0, 0.03], '03-hollow-pines', false],
  [3, { c3_power: true }, [0, 0.1, 6, 0, 0.05], '04-project-echo', true],
  [4, {}, [-4, 0.1, 40, -1.57, 0.05], '05-sleep-ward', false],
  [5, {}, [5, 0.3, 86, -0.11, -0.2], '06-the-tower', true],
];

const only = arg('only', ''); // e.g. --only=02,06 to re-capture some shots
const graphicsOnly = process.argv.includes('--graphics-only'); // re-make icon + feature graphic from existing shots
if (!graphicsOnly) {
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(URL_);
await page.waitForFunction(() => window.__TLS__?.mode === 'menu', null, { timeout: 120000 });
if (!only) await page.screenshot({ path: `${OUT}/screenshots/00-main-menu.png` });
for (const [n, flags, [x, dy, z, yaw, pitch], name, light] of SHOTS.filter((s) => !only || only.split(',').some((o) => s[3].startsWith(o)))) {
  await page.evaluate(([p, n, flags]) => { const g = window.__TLS__; g.settings.applyPreset(p); g.settings.update((v) => { v.privacy.consentAskedAt = 1; }); g.ui.closeAll(); g.state.startRun('normal', n); Object.assign(g.state.run.flags, flags, { [`chapter_started:${n}`]: true }); void g.loadChapter(n, false); }, [preset, n, flags]);
  await page.waitForFunction(() => window.__TLS__.mode === 'playing', null, { timeout: 400000, polling: 1000 });
  await page.evaluate(([x, dy, z, yaw, pitch, light]) => { const g = window.__TLS__; const w = g.world; w.player.seat = null; w.player.noclip = true; const y = (w.terrain ? w.terrain.height(x, z) : 0) + dy; w.player.teleport(new w.player.position.constructor(x, y, z), yaw, pitch); w.player.pitch = pitch; if (light) { g.state.addItem('flashlight'); g.state.run.flashlightOn = true; g.state.run.battery = 1; } g.ui.showHud(false); }, [x, dy, z, yaw, pitch, light]);
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${OUT}/screenshots/${name}.png`, timeout: 240000 }); // software GL is slow at 1080p
  console.log('captured', name);
}
await browser.close();
}

// Play requires a 512x512 32-bit PNG icon; the logo is rasterized for the feature graphic.
await svgToPngs([
  { svg: 'public/assets/images/branding/icon.svg', out: `${OUT}/icon-512.png`, width: 512 },
  { svg: 'public/assets/images/branding/logo.svg', out: `${OUT}/.logo-tmp.png`, width: 620, height: 213 },
]);
execFileSync('convert', [`${OUT}/screenshots/01-storm-road.png`, '-resize', '1024x576^', '-gravity', 'center', '-extent', '1024x500',
  `${OUT}/.logo-tmp.png`, '-gravity', 'center', '-geometry', '+0-10', '-composite', `${OUT}/feature-graphic-1024x500.png`]);
rmSync(`${OUT}/.logo-tmp.png`, { force: true });
writeFileSync(`${OUT}/screenshots/README.md`, `Captured ${new Date().toISOString()} from the running game (preset: ${preset}, software renderer) by scripts/capture-store-assets.mjs. Re-capture on a real GPU for final store art.\n`);
console.log('done');
