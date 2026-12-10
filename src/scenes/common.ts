import { Color3, Mesh, MeshBuilder, SpotLight, TransformNode, Vector3, ParticleSystem, Color4, Texture, DynamicTexture } from '@babylonjs/core';
import type { World } from '../engine/World';
import type { PuzzleEnv } from '../puzzles/PuzzleBase';

export const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

export function puzzleEnv(w: World): PuzzleEnv {
  return { ui: w.ui, audio: w.audio, requestHint: () => w.game.requestHint(), hintsEnabled: w.game.settings.value.accessibility.puzzleHints };
}

/** Rain + lightning with exposure flash, delayed thunder by distance and camera rumble. */
export function storm(w: World, intensity = 1, gapMin = 10, gapMax = 24): void {
  const g = w.game;
  w.atmo.startRain(w.player.camera, g.settings.value.graphics.particleQuality, intensity);
  w.atmo.onLightning = (strength, distance) => {
    g.gfx.flash(w.scene, strength * 0.9, g.settings.value.accessibility.reducedFlashing);
    const delay = 250 + distance * 2600;
    setTimeout(() => { if (w.disposed) return; g.audio.play(distance < 0.55 ? 'thunder' : 'thunder_far', { volume: 0.6 + strength * 0.3 }); if (distance < 0.5) w.player.addShake(0.25 * strength); }, delay);
  };
  w.atmo.enableLightning(gapMin, gapMax);
}

/** Keep the player inside a rectangular play area with invisible walls. */
export function bounds(w: World, minX: number, maxX: number, minZ: number, maxZ: number, height = 200): void {
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, sx = maxX - minX, sz = maxZ - minZ;
  w.blocker('bound_n', V(cx, 0, maxZ), [sx, height, 1]); w.blocker('bound_s', V(cx, 0, minZ), [sx, height, 1]);
  w.blocker('bound_e', V(maxX, 0, cz), [1, height, sz]); w.blocker('bound_w', V(minX, 0, cz), [1, height, sz]);
}

/**
 * Adam's car: an original procedural sedan (PBR clear-coat paint, glass, rubber, chrome) with
 * hinged driver door, trunk lid, headlights and hazard lights. Placeholder for a licensed car model
 * (see docs/ASSET_LICENSES.md "Replaceable placeholders").
 */
export function buildCar(w: World, pos: Vector3, yaw: number) {
  const s = w.scene; const m = w.mats;
  const root = new TransformNode('car', s); root.position.copyFrom(pos); root.rotation.y = yaw;
  const paint = m.plain('carPaint', new Color3(0.16, 0.035, 0.03), 0.32, 0.6, { clearCoat: true });
  const glass = m.plain('carGlass', new Color3(0.02, 0.025, 0.03), 0.04, 0.2, { alpha: 0.55 });
  const rubber = m.plain('rubber', new Color3(0.02, 0.02, 0.02), 0.85, 0);
  const chrome = m.plain('chrome', new Color3(0.8, 0.8, 0.82), 0.12, 1);
  const interior = m.plain('carInterior', new Color3(0.05, 0.045, 0.04), 0.8, 0);
  const part = (name: string, opts: Parameters<typeof MeshBuilder.CreateBox>[1], p: Vector3, mat = paint, parent: TransformNode = root) => { const b = MeshBuilder.CreateBox(name, opts, s); b.parent = parent; b.position.copyFrom(p); b.material = mat; b.receiveShadows = true; w.addCaster(b); return b; };
  // lower body with bevelled look: main slab + front/rear tapers
  part('car_body', { width: 1.82, height: 0.62, depth: 4.5 }, V(0, 0.62, 0));
  const hood = part('car_hood', { width: 1.78, height: 0.08, depth: 1.35 }, V(0, 0.95, 1.5)); hood.rotation.x = 0.06;
  part('car_trunkbase', { width: 1.78, height: 0.08, depth: 0.95 }, V(0, 0.95, -1.75));
  // cabin (roof + pillars + glass)
  part('car_roof', { width: 1.5, height: 0.07, depth: 1.8 }, V(0, 1.5, -0.15));
  const ws = part('car_windshield', { width: 1.5, height: 0.04, depth: 0.85 }, V(0, 1.24, 0.98), glass); ws.rotation.x = -0.95;
  const rw = part('car_rearglass', { width: 1.5, height: 0.04, depth: 0.7 }, V(0, 1.24, -1.25), glass); rw.rotation.x = 0.9;
  for (const sx of [-1, 1]) {
    part(`car_sideglass${sx}`, { width: 0.04, height: 0.42, depth: 1.75 }, V(sx * 0.77, 1.25, -0.15), glass);
    part(`car_sill${sx}`, { width: 0.06, height: 0.08, depth: 3.2 }, V(sx * 0.92, 0.35, 0), chrome);
  }
  // interior hint (seats/dash) visible through glass
  part('car_dash', { width: 1.6, height: 0.3, depth: 0.4 }, V(0, 1.0, 0.65), interior);
  part('car_seat', { width: 0.55, height: 0.7, depth: 0.15 }, V(-0.4, 1.0, -0.4), interior);
  // bumpers, plates
  part('car_fbumper', { width: 1.86, height: 0.2, depth: 0.18 }, V(0, 0.42, 2.27), chrome);
  part('car_rbumper', { width: 1.86, height: 0.2, depth: 0.18 }, V(0, 0.42, -2.27), chrome);
  // wheels
  for (const [x, z] of [[-0.85, 1.4], [0.85, 1.4], [-0.85, -1.45], [0.85, -1.45]]) {
    const t = MeshBuilder.CreateCylinder('car_tyre', { diameter: 0.68, height: 0.24, tessellation: 24 }, s); t.parent = root; t.rotation.z = Math.PI / 2; t.position.set(x, 0.34, z); t.material = rubber; w.addCaster(t);
    const r = MeshBuilder.CreateCylinder('car_rim', { diameter: 0.4, height: 0.25, tessellation: 16 }, s); r.parent = root; r.rotation.z = Math.PI / 2; r.position.set(x * 1.01, 0.34, z); r.material = chrome;
  }
  // lights
  const headMat = m.plain('headlight', new Color3(1, 0.95, 0.85), 0.1, 0, { emissive: new Color3(2.2, 2.1, 1.8) });
  const tailMat = m.plain('taillight', new Color3(0.6, 0.05, 0.03), 0.2, 0, { emissive: new Color3(1.6, 0.08, 0.05) });
  const heads = [-0.62, 0.62].map((x) => part('car_head', { width: 0.36, height: 0.14, depth: 0.05 }, V(x, 0.78, 2.26), headMat));
  const tails = [-0.66, 0.66].map((x) => part('car_tail', { width: 0.3, height: 0.12, depth: 0.05 }, V(x, 0.8, -2.26), tailMat));
  const beams = [-0.62, 0.62].map((x) => { const l = new SpotLight('car_beam', V(x, 0.8, 2.3), V(0, -0.12, 1), 0.9, 12, s); l.parent = root; l.diffuse = new Color3(1, 0.95, 0.85); l.intensity = 40; l.range = 45; return l; });
  // driver door (hinged at front edge)
  const doorHinge = new TransformNode('car_doorhinge', s); doorHinge.parent = root; doorHinge.position.set(-0.92, 0, 0.6);
  const door = part('car_door', { width: 0.06, height: 0.62, depth: 1.15 }, V(0, 0.68, -0.58), paint, doorHinge);
  const doorGlass = part('car_doorglass', { width: 0.04, height: 0.4, depth: 1.0 }, V(0.01, 1.22, -0.55), glass, doorHinge);
  // trunk lid hinged at rear window base
  const trunkHinge = new TransformNode('car_trunkhinge', s); trunkHinge.parent = root; trunkHinge.position.set(0, 1.0, -1.3);
  const trunk = part('car_trunklid', { width: 1.74, height: 0.07, depth: 0.95 }, V(0, 0, -0.47), paint, trunkHinge);
  // one collider for the whole car
  const col = MeshBuilder.CreateBox('car_col', { width: 1.9, height: 1.5, depth: 4.6 }, s); col.parent = root; col.position.y = 0.75; col.isVisible = false; col.checkCollisions = true; col.isPickable = false;
  return { root, door, doorGlass, doorHinge, trunk, trunkHinge, heads, tails, beams, headMat, tailMat, col };
}

/** Steam/smoke puff (engine bay, vents). */
export function steam(w: World, pos: Vector3, rate = 30): ParticleSystem {
  const ps = new ParticleSystem('steam', 200, w.scene);
  const t = new DynamicTexture('puff', { width: 64, height: 64 }, w.scene, false);
  const ctx = t.getContext() as unknown as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64); t.hasAlpha = true; t.update();
  ps.particleTexture = t as unknown as Texture; ps.emitter = pos; ps.minEmitBox = V(-0.3, 0, -0.3); ps.maxEmitBox = V(0.3, 0, 0.3);
  ps.color1 = new Color4(0.7, 0.72, 0.75, 0.18); ps.color2 = new Color4(0.5, 0.52, 0.55, 0.1); ps.colorDead = new Color4(0.4, 0.4, 0.4, 0);
  ps.minSize = 0.3; ps.maxSize = 1.1; ps.minLifeTime = 1.5; ps.maxLifeTime = 3; ps.emitRate = rate;
  ps.direction1 = V(-0.2, 1, -0.2); ps.direction2 = V(0.2, 1.6, 0.2); ps.minEmitPower = 0.3; ps.maxEmitPower = 0.7;
  ps.blendMode = ParticleSystem.BLENDMODE_STANDARD; ps.start();
  return ps;
}

/** Electrical sparks + hazard zone (live cables). */
export function sparks(w: World, pos: Vector3, when: () => boolean): void {
  const ps = new ParticleSystem('sparks', 120, w.scene);
  const t = new DynamicTexture('spark', { width: 16, height: 16 }, w.scene, false);
  const ctx = t.getContext() as unknown as CanvasRenderingContext2D; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(8, 8, 6, 0, 7); ctx.fill(); t.hasAlpha = true; t.update();
  ps.particleTexture = t as unknown as Texture; ps.emitter = pos;
  ps.color1 = new Color4(1, 0.9, 0.5, 1); ps.color2 = new Color4(0.6, 0.8, 1, 1); ps.colorDead = new Color4(1, 0.4, 0.1, 0);
  ps.minSize = 0.02; ps.maxSize = 0.05; ps.minLifeTime = 0.2; ps.maxLifeTime = 0.6; ps.emitRate = 0; ps.manualEmitCount = 0;
  ps.direction1 = V(-1, 1, -1); ps.direction2 = V(1, 2, 1); ps.minEmitPower = 1; ps.maxEmitPower = 3; ps.gravity = V(0, -9.8, 0);
  ps.blendMode = ParticleSystem.BLENDMODE_ADD; ps.start();
  const light = w.pointLight('sparkLight', pos.clone(), new Color3(0.6, 0.8, 1), 0, 6);
  let t2 = 0;
  w.onUpdate((dt) => { t2 -= dt; if (when() && t2 <= 0) { t2 = 0.3 + Math.random() * 1.4; ps.manualEmitCount = 25 + Math.floor(Math.random() * 30); light.intensity = 8; setTimeout(() => { light.intensity = 0; }, 80); } });
  w.sound('amb_electric', pos, { when });
  w.hazard(pos, 1.6, 30, 'electric', when);
}

/** A hanging/standing lantern with warm flickering light. */
export function lantern(w: World, pos: Vector3, lit = true): void {
  w.place('lantern', pos, { scale: 1.1, collider: false });
  if (lit) w.pointLight('lanternLight', pos.add(V(0, 0.25, 0)), new Color3(1, 0.62, 0.28), 2.2, 9, { flicker: 0.3 });
}

export function sign(w: World, name: string, pos: Vector3, rotY: number, lines: string[], size: [number, number] = [1.2, 0.5], bg = '#1d2420', fg = '#d6d0bf'): Mesh {
  const plane = MeshBuilder.CreatePlane(name, { width: size[0], height: size[1] }, w.scene);
  plane.position.copyFrom(pos); plane.rotation.y = rotY;
  const { mat } = w.mats.screen(`${name}_m`, (ctx, W, H) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = fg; ctx.lineWidth = 6; ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lh = H / (lines.length + 1);
    lines.forEach((l, i) => { ctx.font = `${i === 0 ? 'bold ' : ''}${Math.floor(lh * 0.55)}px Georgia, serif`; ctx.fillText(l, W / 2, lh * (i + 1)); });
  }, 512, Math.round(512 * size[1] / size[0]), 0.35);
  plane.material = mat;
  return plane;
}

export function interiorLight(w: World, name: string, pos: Vector3, color = new Color3(1, 0.85, 0.65), intensity = 3, range = 10, when?: () => boolean, flicker = 0) {
  return w.lamp(name, pos, color, intensity, range, { when, flicker });
}

export interface Gap { side: -1 | 1; at: number; width: number; height?: number }
/**
 * Axis-aligned corridor (floor, two walls, ceiling) from a to b along X or Z. `gaps` leave holes in a
 * side wall (side -1 = left/west/south, +1 = right/east/north) where rooms or doors attach.
 */
export function corridor(w: World, name: string, axis: 'x' | 'z', fixed: number, from: number, to: number, o: { width?: number; height?: number; y?: number; wall?: import('../config/assets').TextureKey; floor?: import('../config/assets').TextureKey; gaps?: Gap[]; surface?: string } = {}): void {
  const W = o.width ?? 3.2, Hh = o.height ?? 3, y = o.y ?? 0;
  const len = to - from, mid = (from + to) / 2;
  const at = (along: number, across: number, yy: number) => (axis === 'z' ? V(fixed + across, yy, along) : V(along, yy, fixed + across));
  const size = (alongLen: number, acrossLen: number, h: number): [number, number, number] => (axis === 'z' ? [acrossLen, h, alongLen] : [alongLen, h, acrossLen]);
  const fl = w.buildings.block(`${name}_floor`, size(len, W + 0.4, 0.2), at(mid, 0, y - 0.1), o.floor ?? 'concreteFloor', { surface: o.surface ?? 'concrete', uv: 2.5 });
  fl.receiveShadows = true;
  const ce = w.buildings.block(`${name}_ceil`, size(len, W + 0.4, 0.2), at(mid, 0, y + Hh + 0.1), o.wall ?? 'concreteWall', { collide: false, uv: 2.5 });
  ce.isPickable = false;
  for (const side of [-1, 1] as const) {
    const gaps = (o.gaps ?? []).filter((g) => g.side === side).sort((a, b) => a.at - b.at);
    let cur = from;
    const seg = (a: number, b: number, y0: number, y1: number) => { if (b - a < 0.02 || y1 - y0 < 0.02) return; w.buildings.block(`${name}_w`, size(b - a, 0.2, y1 - y0), at((a + b) / 2, side * (W / 2 + 0.1), y + (y0 + y1) / 2), o.wall ?? 'concreteWall', { uv: 2 }); };
    for (const g of gaps) { seg(cur, g.at - g.width / 2, 0, Hh); seg(g.at - g.width / 2, g.at + g.width / 2, g.height ?? Hh, Hh); cur = g.at + g.width / 2; }
    seg(cur, to, 0, Hh);
  }
}

/** Interior room (no roof) with door openings; returns doorway list. */
export function room(w: World, name: string, x: number, z: number, wd: number, dp: number, h: number, openings: import('../environments/Buildings').Opening[], o: { y?: number; wall?: import('../config/assets').TextureKey; inner?: import('../config/assets').TextureKey; floor?: import('../config/assets').TextureKey; surface?: string } = {}) {
  return w.buildings.build({ name, x, z, y: o.y ?? 0, w: wd, d: dp, h, wall: o.wall ?? 'concreteWall', interiorWall: o.inner, floor: o.floor ?? 'concreteFloor', ceiling: o.wall ?? 'concreteWall', roof: 'none', surface: o.surface ?? 'concrete', openings, thickness: 0.2 });
}

/** Underground lighting: red emergency lamps until `powered`, then cold fluorescents. */
export function facilityLight(w: World, name: string, pos: Vector3, powered: () => boolean, range = 11) {
  w.place('fluorescent', pos.add(V(0, -0.02, 0)), { collider: false, scale: 1 });
  w.pointLight(`${name}_on`, pos.add(V(0, -0.4, 0)), new Color3(0.82, 0.92, 1), 3.2, range, { when: powered, flicker: 0.08 });
  w.pointLight(`${name}_em`, pos.add(V(0, -0.4, 0)), new Color3(1, 0.12, 0.06), 1.6, range * 0.8, { when: () => !powered() });
}
