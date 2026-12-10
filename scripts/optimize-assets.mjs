#!/usr/bin/env node
// Mobile texture budget pass (requires ImageMagick `convert` on the machine that runs it).
// - model textures:   max 512 px, JPEG q78   (props are small on screen)
// - hero items:       max 1024 px            (items the player inspects up close)
// - surface textures: max 1024 px, JPEG q82  (tiling ground/wall materials)
// Files are rewritten in place with the same name so glTF references stay valid.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const HERO = ['vintage_radio_transceiver', 'vintage_flashlight', 'portable_generator'];
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
let before = 0, after = 0;
for (const f of walk(path.join(ROOT, 'public/assets')).filter((f) => /\.(jpe?g|png)$/i.test(f))) {
  const s0 = fs.statSync(f).size; before += s0;
  const isModel = f.includes('/models/');
  const hero = HERO.some((h) => f.includes(`/${h}/`));
  const max = isModel && !hero ? 512 : 1024;
  const q = isModel ? 78 : 82;
  const tmp = f + '.tmp.jpg';
  execFileSync('convert', [f, '-resize', `${max}x${max}>`, '-strip', '-quality', String(q), tmp]);
  if (fs.statSync(tmp).size < s0) fs.renameSync(tmp, f); else fs.unlinkSync(tmp);
  after += fs.statSync(f).size;
}
console.log(`textures: ${(before / 1e6).toFixed(1)} MB -> ${(after / 1e6).toFixed(1)} MB`);
