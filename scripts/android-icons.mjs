#!/usr/bin/env node
/**
 * Generates the Android launcher icons and splash images from the original branding SVGs
 * (public/assets/images/branding/icon.svg, logo.svg), replacing Capacitor's default artwork.
 * Requires ImageMagick (`convert`) and Playwright's Chromium (SVG rasterizing). Usage: node scripts/android-icons.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { svgToPngs } from './lib/svg-png.mjs';

const RES = 'android/app/src/main/res';
const TMP = mkdtempSync(join(tmpdir(), 'tls-icons-'));
const ICON = join(TMP, 'icon.png'), LOGO = join(TMP, 'logo.png');
await svgToPngs([
  { svg: 'public/assets/images/branding/icon.svg', out: ICON, width: 1024 },
  { svg: 'public/assets/images/branding/logo.svg', out: LOGO, width: 1920, height: 660 },
]);
const BG = '#05070a';
const im = (...a) => execFileSync('convert', a, { stdio: 'inherit' });

const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(densities)) {
  const legacy = Math.round(48 * k), fg = Math.round(108 * k);
  const dir = `${RES}/mipmap-${d}`;
  im('-background', 'none', ICON, '-resize', `${legacy}x${legacy}`, `${dir}/ic_launcher.png`);
  // round legacy icon: circular mask
  im('-background', 'none', ICON, '-resize', `${legacy}x${legacy}`,
    '(', '-size', `${legacy}x${legacy}`, 'xc:none', '-fill', 'white', '-draw', `circle ${legacy / 2},${legacy / 2} ${legacy / 2},0`, ')',
    '-compose', 'DstIn', '-composite', `${dir}/ic_launcher_round.png`);
  // adaptive foreground: launchers show only the centre 72 of 108 dp, so the artwork is inset to 74%
  // (its square edges fall outside the visible area; the background layer uses the same colour)
  const inner = Math.round(fg * 0.74);
  im('-size', `${fg}x${fg}`, `xc:${BG}`, '(', ICON, '-resize', `${inner}x${inner}`, ')', '-gravity', 'center', '-composite', `${dir}/ic_launcher_foreground.png`);
}
writeFileSync(`${RES}/values/ic_launcher_background.xml`,
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n</resources>\n`);

// splash screens: dark background, centred logo, same sizes as the existing files
for (const dir of readdirSync(RES).filter((n) => n.startsWith('drawable'))) {
  const files = readdirSync(`${RES}/${dir}`).filter((f) => f === 'splash.png');
  for (const f of files) {
    const p = `${RES}/${dir}/${f}`;
    const [w, h] = execFileSync('identify', ['-format', '%w %h', p]).toString().split(' ').map(Number);
    const lw = Math.round(Math.min(w, h * 1.6) * 0.72);
    im('-size', `${w}x${h}`, `xc:${BG}`, '(', '-background', 'none', LOGO, '-resize', `${lw}x`, ')', '-gravity', 'center', '-composite', p);
  }
}
rmSync(TMP, { recursive: true, force: true });
console.log('Android icons and splash images generated.');
