/**
 * Dev-only Asset Manager: browse every model, surface texture, HDRI and sound registered in the central
 * configs, preview it in isolation, and test a replacement file before editing the config. Not included
 * in production builds (vite.config.ts only bundles index.html).
 */
import { ArcRotateCamera, Color4, Engine, HDRCubeTexture, HemisphericLight, MeshBuilder, Scene, Vector3, DirectionalLight, LoadAssetContainerAsync, type AssetContainer } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { MODELS, TEXTURES, ENVIRONMENTS } from '../src/config/assets';
import { Materials } from '../src/rendering/Materials';
import audio from '../src/config/audio.json';
import manifest from '../public/manifest/asset-manifest.json';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const info = document.getElementById('info')!;
const engine = new Engine(canvas, true);
const scene = new Scene(engine); scene.clearColor = new Color4(0.06, 0.07, 0.09, 1);
const cam = new ArcRotateCamera('cam', 0.8, 1.1, 4, Vector3.Zero(), scene); cam.attachControl(canvas, true); cam.wheelPrecision = 40; cam.minZ = 0.01;
new HemisphericLight('h', new Vector3(0, 1, 0), scene).intensity = 0.6;
const sun = new DirectionalLight('d', new Vector3(-1, -2, -1), scene); sun.intensity = 2;
scene.environmentTexture = new HDRCubeTexture(ENVIRONMENTS.nightMoon, scene, 128, false, true, false, true); scene.environmentIntensity = 1.4;
const mats = new Materials(scene);
let current: AssetContainer | null = null; let preview = MeshBuilder.CreateSphere('p', { diameter: 1.6, segments: 48 }, scene); preview.setEnabled(false);
let audioEl: HTMLAudioElement | null = null;
type Entry = { id: string; localPath?: string; license: string; authors: unknown; sourceUrl: string };
const allEntries = [...manifest.models, ...manifest.textures, ...manifest.hdris] as unknown as Entry[];
const lic = (path: string) => allEntries.find((a) => path.includes(a.id));

async function showModel(key: string, url: string) {
  current?.dispose(); current = null; preview.setEnabled(false);
  const t0 = performance.now();
  try {
    const c = await LoadAssetContainerAsync(url, scene); c.addAllToScene(); current = c;
    const { min, max } = c.meshes.reduce((acc, m) => { m.computeWorldMatrix(true); const b = m.getBoundingInfo().boundingBox; return { min: Vector3.Minimize(acc.min, b.minimumWorld), max: Vector3.Maximize(acc.max, b.maximumWorld) }; }, { min: new Vector3(1e9, 1e9, 1e9), max: new Vector3(-1e9, -1e9, -1e9) });
    const size = max.subtract(min); cam.setTarget(min.add(size.scale(0.5))); cam.radius = Math.max(size.length() * 1.3, 0.5);
    const tris = c.meshes.reduce((n, m) => n + ((m.getTotalIndices?.() ?? 0) / 3), 0);
    const l = lic(url);
    info.textContent = `MODEL ${key}\n${url}\nsize ${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m · ${Math.round(tris)} tris · ${c.meshes.length} meshes · ${c.materials.length} materials\nloaded in ${(performance.now() - t0).toFixed(0)} ms\n${l ? `licence: ${l.license} · ${typeof l.authors === 'string' ? l.authors : ''}\n${l.sourceUrl}` : 'licence: not in manifest — document it!'}`;
  } catch (e) { info.textContent = `FAILED ${url}\n${e}`; }
}
function showTexture(key: keyof typeof TEXTURES) {
  current?.dispose(); current = null; preview.setEnabled(true); preview.material = mats.surface(key, { uScale: 2 }); cam.setTarget(Vector3.Zero()); cam.radius = 3.5;
  const t = TEXTURES[key]; const l = lic(t.diff);
  info.textContent = `TEXTURE ${key}\n${t.diff}\n${t.nor}\n${t.arm}\n${l ? `licence: ${l.license} · ${l.sourceUrl}` : 'licence: not in manifest'}`;
}
function playSound(key: string, def: { file: string; variations?: number }) {
  audioEl?.pause();
  const file = def.variations ? def.file.replace(/\.mp3$/, '-1.mp3') : def.file;
  audioEl = new Audio(`assets/audio/${file}`.replace('assets/audio/assets/audio/', 'assets/audio/')); void audioEl.play();
  info.textContent = `SOUND ${key}\n${JSON.stringify(def, null, 2)}\n(original synthesized placeholder — see docs/ASSET_LICENSES.md)`;
}

function build(filter = '') {
  const list = document.getElementById('list')!; list.innerHTML = '';
  const section = (title: string, entries: [string, () => void][]) => {
    const f = entries.filter(([k]) => k.toLowerCase().includes(filter.toLowerCase())); if (!f.length) return;
    const h = document.createElement('h2'); h.textContent = `${title} (${f.length})`; list.append(h);
    for (const [k, fn] of f) { const b = document.createElement('button'); b.className = 'item'; b.textContent = k; b.onclick = () => { list.querySelectorAll('.sel').forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); fn(); }; list.append(b); }
  };
  section('Models', Object.entries(MODELS).map(([k, url]) => [k, () => void showModel(k, url as string)]));
  section('Textures', (Object.keys(TEXTURES) as (keyof typeof TEXTURES)[]).map((k) => [k, () => showTexture(k)]));
  const sounds = ((audio as { sounds?: Record<string, { file: string }> }).sounds ?? audio) as Record<string, { file: string; variations?: number }>;
  section('Sounds', Object.entries(sounds).map(([k, d]) => [k, () => playSound(k, d)]));
  const h = document.createElement('h2'); h.textContent = 'Test a replacement file'; list.append(h);
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.glb,.gltf,.mp3,.ogg,.wav'; list.append(inp);
  inp.onchange = () => { const f = inp.files?.[0]; if (!f) return; const url = URL.createObjectURL(f); if (/\.(glb|gltf)$/i.test(f.name)) void showModel(f.name, url + '#.glb'); else { audioEl?.pause(); audioEl = new Audio(url); void audioEl.play(); info.textContent = `Playing ${f.name}`; } };
}
build();
(document.getElementById('filter') as HTMLInputElement).oninput = (e) => build((e.target as HTMLInputElement).value);
engine.runRenderLoop(() => scene.render());
window.addEventListener('resize', () => engine.resize());
