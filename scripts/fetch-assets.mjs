#!/usr/bin/env node
// Downloads the CC0 assets listed in scripts/asset-list.mjs from Poly Haven
// into public/assets and writes public/manifest/asset-manifest.json.
// Usage: node scripts/fetch-assets.mjs [--dry]   (requires network access to api.polyhaven.com + dl.polyhaven.org)
import fs from 'node:fs';
import path from 'node:path';
import { MODELS, TEXTURES, HDRIS } from './asset-list.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'public', 'assets');
const DRY = process.argv.includes('--dry');
const RES = process.env.PH_RES || '1k';
const API = 'https://api.polyhaven.com';

async function json(url) {
  for (let i = 0; i < 4; i++) {
    try { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return await r.json(); }
    catch (e) { if (i === 3) throw e; await new Promise((s) => setTimeout(s, 1000 * 2 ** i)); }
  }
}
async function download(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return fs.statSync(dest).size;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`);
      const buf = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(dest, buf); return buf.length;
    } catch (e) { if (i === 3) throw e; await new Promise((s) => setTimeout(s, 1000 * 2 ** i)); }
  }
}
const rel = (p) => path.relative(path.join(ROOT, 'public'), p).split(path.sep).join('/');
const authorsOf = (info) => Object.entries(info.authors || {}).map(([n, r]) => `${n} (${r})`).join(', ');

const manifest = { generated: new Date().toISOString(), source: 'Poly Haven', license: 'CC0 1.0 Universal', licenseUrl: 'https://polyhaven.com/license', models: [], textures: [], hdris: [] };
let total = 0;

for (const [id, cat] of MODELS) {
  const [files, info] = await Promise.all([json(`${API}/files/${id}`), json(`${API}/info/${id}`)]);
  const g = files.gltf?.[RES]?.gltf ?? files.gltf?.['1k']?.gltf;
  if (!g) { console.warn('no gltf for', id); continue; }
  let size = g.size + Object.values(g.include || {}).reduce((a, f) => a + f.size, 0);
  const dir = path.join(OUT, 'models', cat, id);
  const local = path.join(dir, `${id}.gltf`);
  console.log(`${id.padEnd(32)} ${(size / 1e6).toFixed(2)} MB`);
  total += size;
  if (!DRY) {
    await download(g.url, local);
    for (const [p, f] of Object.entries(g.include || {})) await download(f.url, path.join(dir, p));
  }
  manifest.models.push({ id, name: info.name, category: cat, localPath: rel(local), sourceUrl: `https://polyhaven.com/a/${id}`, downloadUrl: g.url, authors: authorsOf(info), license: 'CC0 1.0', attributionRequired: false, bytes: size });
}

for (const [id, cat] of TEXTURES) {
  let files, info;
  try { [files, info] = await Promise.all([json(`${API}/files/${id}`), json(`${API}/info/${id}`)]); }
  catch (e) { console.warn('skip texture', id, e.message); continue; }
  const maps = { diff: 'Diffuse', nor_gl: 'nor_gl', arm: 'arm' };
  const entry = { id, name: info.name, category: cat, sourceUrl: `https://polyhaven.com/a/${id}`, authors: authorsOf(info), license: 'CC0 1.0', attributionRequired: false, maps: {} };
  for (const [key, field] of Object.entries(maps)) {
    const f = files[field]?.[RES]?.jpg ?? files[field]?.['1k']?.jpg;
    if (!f) { console.warn(`  ${id} missing ${key}`); continue; }
    const local = path.join(OUT, 'textures', cat, `${id}_${key}.jpg`);
    total += f.size;
    if (!DRY) await download(f.url, local);
    entry.maps[key] = rel(local);
  }
  console.log(`tex ${id}`);
  manifest.textures.push(entry);
}

for (const [id, cat] of HDRIS) {
  const [files, info] = await Promise.all([json(`${API}/files/${id}`), json(`${API}/info/${id}`)]);
  const f = files.hdri['1k'].hdr;
  const local = path.join(OUT, cat, `${id}_1k.hdr`);
  total += f.size;
  if (!DRY) await download(f.url, local);
  manifest.hdris.push({ id, name: info.name, localPath: rel(local), sourceUrl: `https://polyhaven.com/a/${id}`, authors: authorsOf(info), license: 'CC0 1.0', attributionRequired: false });
  console.log(`hdri ${id}`);
}

console.log(`TOTAL ${(total / 1e6).toFixed(1)} MB`);
if (!DRY) {
  fs.mkdirSync(path.join(ROOT, 'public', 'manifest'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'public', 'manifest', 'asset-manifest.json'), JSON.stringify(manifest, null, 2));
}
