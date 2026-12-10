import { Color3, Mesh, MeshBuilder, TransformNode, Vector3 } from '@babylonjs/core';
import type { ChapterModule } from './types';
import type { World } from '../engine/World';
import { Terrain } from '../environments/Terrain';
import { Vegetation } from '../environments/Vegetation';
import { CircuitPuzzle, parseLayout } from '../puzzles/CircuitPuzzle';
import { FrequencyPuzzle } from '../puzzles/FrequencyPuzzle';
import { EvidenceMatchPuzzle } from '../puzzles/EvidenceMatchPuzzle';
import { TOWER } from '../puzzles/layouts';
import { distToPolyline, rng } from '../utils/math';
import { EVIDENCE } from '../config/evidence';
import { ENDING_RULES } from '../config/game';
import type { EndingId } from '../story/endings';
import { V, bounds, lantern, puzzleEnv, room, sign, storm } from './common';

/**
 * Chapter 5 — The Last Transmission. The ridge path from the service lift to the transmission tower:
 * maintenance shed (heavy fuse), tower breaker, phase alignment, evidence console and the master switch.
 */
const PATH: [number, number][] = [[0, -6], [6, 20], [-4, 46], [8, 74], [2, 100], [0, 116]];
const TOWER_AT = { x: 0, z: 128 };
const SHED = { x: 14, z: 110 };
const base = (_x: number, z: number) => Math.min(z, 120) * 0.22;

/** Lattice tower made from box struts: four tapering legs, cross bracing, platforms and an antenna. */
function lattice(w: World, at: Vector3, height: number): TransformNode {
  const s = w.scene; const root = new TransformNode('tower', s); root.position.copyFrom(at);
  const steel = w.mats.plain('towerSteel', new Color3(0.32, 0.3, 0.28), 0.55, 0.85);
  const strut = (a: Vector3, b: Vector3, t = 0.12) => {
    const d = b.subtract(a); const L = d.length();
    const m = MeshBuilder.CreateBox('strut', { width: t, height: L, depth: t }, s); m.parent = root; m.material = steel;
    m.position = a.add(b).scale(0.5);
    const up = new Vector3(0, 1, 0); const axis = Vector3.Cross(up, d.normalize()); const ang = Math.acos(Math.min(1, Math.max(-1, Vector3.Dot(up, d.normalize()))));
    if (axis.lengthSquared() > 1e-6) m.rotate(axis.normalize(), ang);
    m.isPickable = false; w.addCaster(m); return m;
  };
  const half = (y: number) => 3.2 * (1 - y / height) + 0.5;
  const corners = (y: number) => [V(-half(y), y, -half(y)), V(half(y), y, -half(y)), V(half(y), y, half(y)), V(-half(y), y, half(y))];
  const levels = 9;
  for (let i = 0; i < levels; i++) {
    const y0 = (height / levels) * i, y1 = (height / levels) * (i + 1);
    const a = corners(y0), b = corners(y1);
    for (let k = 0; k < 4; k++) {
      strut(a[k], b[k], 0.22 - i * 0.012);
      strut(b[k], b[(k + 1) % 4], 0.08);
      strut(a[k], b[(k + 1) % 4], 0.06);
    }
  }
  const top = height;
  strut(V(0, top, 0), V(0, top + 9, 0), 0.14);
  const red = w.mats.plain('towerRedLight', new Color3(1, 0.1, 0.05), 0.4, 0, { emissive: new Color3(8, 0.5, 0.2) });
  const bulb = MeshBuilder.CreateSphere('tower_bulb', { diameter: 0.5 }, s); bulb.parent = root; bulb.position.y = top + 9.2; bulb.material = red;
  w.onUpdate(() => bulb.setEnabled(Math.sin(performance.now() / 500) > 0));
  // dishes
  for (const [y, ry] of [[top * 0.7, 0.4], [top * 0.82, 2.4]] as const) {
    const dish = MeshBuilder.CreateCylinder('dish', { diameterTop: 1.8, diameterBottom: 0.3, height: 0.5, tessellation: 20 }, s); dish.parent = root; dish.position = V(Math.sin(ry) * 1.2, y, Math.cos(ry) * 1.2); dish.rotation.set(Math.PI / 2, ry, 0); dish.material = w.mats.plain('dishWhite', new Color3(0.7, 0.7, 0.68), 0.5, 0.2);
  }
  // collider for the legs
  const col = MeshBuilder.CreateBox('tower_col', { width: 7.4, height: 4, depth: 7.4 }, s); col.parent = root; col.position.y = 2; col.isVisible = false; col.checkCollisions = false;
  for (const c of corners(0)) w.blocker('tower_leg', at.add(c).add(V(0, 2, 0)), [0.6, 4, 0.6]);
  return root;
}

function finalPuzzle(w: World) {
  return new FrequencyPuzzle(puzzleEnv(w), 'final_transmission', 'Phase Alignment', 'Generate the inverted carrier', [
    { label: 'LOW', targetFreq: 2.2, targetAmp: 0.7, targetPhase: 180 },
    { label: 'CARRIER', targetFreq: 4.6, targetAmp: 0.55, targetPhase: 180 },
    { label: 'SUBCARRIER', targetFreq: 7.3, targetAmp: 0.35, targetPhase: 180 },
  ], true, ['Match each ghost wave, then set the phase so your wave is its mirror image.', 'Every band needs exactly 180° phase. The tower logbook explains the cancellation.'], () => w.audio.play('amb_static', { volume: 0.25 }));
}

export const chapter5: ChapterModule = {
  n: 5,
  music: 'music_final',
  ambience: ['amb_rain', 'amb_wind', 'amb_electric'],
  grade: 'finale',
  outdoor: true,
  fog: 0.018,
  tip: 'The ending you get depends on what you saved, who you trusted and what you can prove.',
  models: ['deadTree', 'stump', 'fern', 'grass', 'branches', 'mossRocks', 'boulder', 'shrub', 'utilityBox', 'powerBox', 'consolePanel', 'metalRack', 'steelShelves', 'toolbox',
    'clipboard', 'binder', 'lantern', 'medkit', 'barrel', 'crate', 'jerrycan', 'radio', 'wallLamp', 'officeDesk', 'metalStool', 'roadBarrier', 'circuitBoard'],

  async build(w) {
    const s = w.scene; const st = w.state;
    w.atmo.setup({ hdri: 'nightMoon', envIntensity: 0.5, fogDensity: 0.018, fogColor: new Color3(0.05, 0.05, 0.065), moonIntensity: 0.9, ambient: 0.24, skyTint: new Color3(0.07, 0.065, 0.09) });
    storm(w, 1.2, 6, 14);

    const terrain = new Terrain({ size: 380, resolution: 170, seed: 21, amplitude: 8, frequency: 0.016, center: [0, 60], baseHeight: base, rim: { start: 0.55, height: 50 },
      flatten: [{ pts: PATH, width: 4, falloff: 5, height: (x, z) => base(x, z) }, { pts: [[TOWER_AT.x - 8, TOWER_AT.z], [TOWER_AT.x + 8, TOWER_AT.z]], width: 22, falloff: 6, height: base(0, 120) }, { pts: [[SHED.x - 3, SHED.z], [SHED.x + 3, SHED.z]], width: 8, falloff: 4, height: base(SHED.x, SHED.z) }] });
    w.terrain = terrain;
    const H = (x: number, z: number) => terrain.height(x, z);
    const G = (x: number, z: number, dy = 0) => V(x, H(x, z) + dy, z);
    terrain.build(s, w.mats.surface('rocks', { wet: 0.5 }));
    terrain.ribbon(s, PATH, 2.6, w.mats.surface('rockyTrail', { wet: 0.5 }), { uvScale: 3, surface: 'grass', name: 'ridgepath', lift: 0.04 });

    const clear = (x: number, z: number) => distToPolyline(x, z, PATH).d > 4 && Math.hypot(x - TOWER_AT.x, z - TOWER_AT.z) > 14 && Math.hypot(x - SHED.x, z - SHED.z) > 7;
    const trees = w.veg.forest(Math.round(700 * w.gfxSettings.vegetationDensity), (r) => { const x = -140 + r() * 280, z = -40 + r() * 200; return clear(x, z) ? G(x, z) : null; }, { seed: 31, deadRatio: 0.2, minScale: 0.6, maxScale: 1.1 });
    trees.forEach((t) => w.addCaster(t));
    Vegetation.treeColliders(s, w.veg.planted.filter((p) => distToPolyline(p.x, p.z, PATH).d < 20));
    const r = rng(9);
    const pl = (n: number) => { const out = []; for (let i = 0, t = 0; i < n && t < n * 10; t++) { const x = -40 + r() * 80, z = -10 + r() * 150; if (!clear(x, z)) continue; out.push({ x, y: H(x, z), z, rotY: r() * 6.28, scale: 0.7 + r() * 0.9 }); i++; } return out; };
    w.assets.scatter('grass', pl(Math.round(600 * w.gfxSettings.vegetationDensity)));
    // mossRocks is a whole ~8 x 7 m rock set: smaller, and kept clear of the path
    w.assets.scatter('mossRocks', pl(160).filter((p) => distToPolyline(p.x, p.z, PATH).d > 9).slice(0, 60).map((p) => ({ ...p, scale: 0.35 + (p.scale - 0.7) * 0.45 })));
    w.assets.scatter('branches', pl(80)); w.assets.scatter('shrub', pl(60));
    for (let i = 0; i < 16; i++) { const x = -40 + r() * 80, z = 0 + r() * 120; if (clear(x, z) && distToPolyline(x, z, PATH).d > 6) w.place('boulder', G(x, z, -0.4), { rotY: r() * 6, scale: 1.2 + r() * 2 }); }

    // lift exit
    w.buildings.block('liftHouse', [3, 3, 3], G(0, -10, 1.5), 'concreteWall', {});
    sign(w, 'c5_lift', G(0, -8.45, 2.2), 0, ['SERVICE LIFT — LEVEL 4'], [1.6, 0.3], '#1a1f24', '#c8d4dc');
    w.place('roadBarrier', G(3, 4), { rotY: 0.5 });
    for (const [x, z] of [[5, 22], [-3, 48], [7, 76], [2, 98]]) lantern(w, G(x + 1.6, z, 0.05), true);
    w.trigger({ id: 'c5_echo', pos: G(-3, 50), radius: 5, onEnter: async () => { w.player.flashlightFlicker = 1; w.audio.play('cine_signal', { volume: 0.7 }); await w.game.dialogue.play('c5_echo'); w.player.flashlightFlicker = 0; } });

    // tower compound
    const tpos = G(TOWER_AT.x, TOWER_AT.z);
    lattice(w, tpos, 46);
    room(w, 'tower_hut', TOWER_AT.x - 9, TOWER_AT.z - 2, 6, 5, 2.8, [{ side: 'e', offset: 0, width: 1.2, height: 2.2, kind: 'door' }, { side: 's', offset: 1.2, width: 1.2, height: 0.9, sill: 1, kind: 'window' }], { y: tpos.y, wall: 'corrugated', inner: 'metalPlate' });
    const hy = tpos.y;
    w.trigger({ id: 'c5_tower_reached', pos: G(0, 114), radius: 5, onEnter: () => st.setFlag('c5_tower_reached') });
    w.sound('amb_electric', tpos.add(V(0, 3, 0)), { volume: 0.8 });
    w.beacon('tower_beacon', tpos.add(V(0, 4, 0)), new Color3(1, 0.15, 0.05), () => st.is('c5_power'));
    w.atmo.onLightning = ((orig) => (strength: number, distance: number) => { orig?.(strength, distance); if (distance < 0.4) w.audio.play('amb_electric', { position: tpos, volume: 0.9 }); })(w.atmo.onLightning);

    // maintenance shed with the heavy fuse
    room(w, 'shed5', SHED.x, SHED.z, 5, 4, 2.6, [{ side: 'w', offset: 0, width: 1.2, height: 2.1, kind: 'door' }], { y: H(SHED.x, SHED.z), wall: 'corrugated', surface: 'metal' });
    const sy = H(SHED.x, SHED.z);
    w.door({ id: 'c5_shed', pos: V(SHED.x - 2.5, sy, SHED.z), rotY: Math.PI / 2, metal: true, tex: 'rustyMetal' });
    w.place('metalRack', V(SHED.x + 1.5, sy, SHED.z + 1.4)); w.place('toolbox', V(SHED.x + 1.5, sy + 0.95, SHED.z + 1.4), { scale: 0.7, collider: false });
    w.pickup({ id: 'c5_fuse', item: 'towerFuse', model: 'circuitBoard', pos: V(SHED.x + 0.8, sy + 0.9, SHED.z - 1.4), scale: 1.1, prompt: 'Take the heavy fuse' });
    w.buildings.block('shed_bench', [1.6, 0.85, 0.7], V(SHED.x + 0.8, sy + 0.425, SHED.z - 1.4), 'cabinetWood');
    w.pickup({ id: 'c5_med', item: 'medkit', model: 'medkit', pos: V(SHED.x + 1.5, sy + 1.5, SHED.z + 1.4), scale: 0.7 });
    w.lamp('shed_l', V(SHED.x, sy + 2.5, SHED.z), new Color3(1, 0.7, 0.4), 1.8, 7, { flicker: 0.5 });

    // tower hut interior: breaker, transmitter console, evidence console, logbook, master switch
    const hx = TOWER_AT.x - 9, hz = TOWER_AT.z - 2;
    w.lamp('hut_l', V(hx, hy + 2.6, hz), new Color3(0.9, 0.95, 1), 2.4, 8, { when: () => st.is('c5_power') });
    w.lamp('hut_em', V(hx, hy + 2.6, hz), new Color3(1, 0.15, 0.05), 1.2, 7, { when: () => !st.is('c5_power') });
    w.document('c5_logbook', 'ev_tower_logbook', 'binder', V(hx - 1.8, hy + 0.79, hz + 1.8), 0.3);
    w.place('officeDesk', V(hx - 1.8, hy, hz + 1.7));
    const breaker = w.place('powerBox', V(hx + 2.7, hy + 1.2, hz + 1.8), { rotY: -Math.PI / 2, pickable: true, unique: true, collider: false, scale: 1.4 });
    w.puzzleStation('tower_circuit', breaker, 'Rewire the tower breaker', () => new CircuitPuzzle(puzzleEnv(w), 'tower_circuit', 'Tower Breaker', 'Transmitter power routing', parseLayout(TOWER.rows), ['The cross junction feeds up, down and right at once.', 'Three relays: top, right and bottom. Follow each branch from the cross.']), async () => {
      st.removeItem('towerFuse'); st.setFlag('c5_power'); w.audio.play('generator_start'); w.audio.play('switch');
    }, { requires: () => (!st.has('towerFuse') ? 'The main fuse socket is empty. There must be a spare in the maintenance shed.' : null) });
    const tx = w.place('consolePanel', V(hx, hy, hz + 2.1), { rotY: Math.PI, pickable: true, unique: true });
    w.puzzleStation('final_transmission', tx, 'Align the inverted carrier', () => finalPuzzle(w), async () => {
      st.setFlag('c5_aligned');
    }, { requires: () => (!st.is('c5_power') ? 'The transmitter console is dead.' : !st.has('phaseKey') ? 'The console needs the Phase Key.' : null) });
    const evc = w.place('radio', V(hx + 1.6, hy + 0.79, hz - 1.9), { rotY: 0, pickable: true, unique: true, collider: false, scale: 1.2 });
    w.buildings.block('ev_bench', [1.8, 0.78, 0.7], V(hx + 1.6, hy + 0.39, hz - 1.9), 'metalPlate', { surface: 'metal' });
    w.interactions.registerNode(evc, { id: 'c5_evidence', prompt: () => (st.is('c5_reviewed') ? 'Evidence console (case assembled)' : 'Assemble the case at the evidence console'), enabled: () => !st.is('c5_reviewed'),
      onInteract: async () => {
        if (!st.is('c5_aligned')) { w.ui.toast('Not yet', 'The uplink must be aligned before the console can record.', 'lock'); return; }
        const p = new EvidenceMatchPuzzle(puzzleEnv(w), st.run.evidence, 5);
        w.game.setGameplayPaused(true, 'puzzle'); const ok = await p.open(); w.game.setGameplayPaused(false, 'puzzle');
        if (!ok) return;
        const keyCount = EVIDENCE.filter((e) => e.key && st.run.evidence.includes(e.id)).length;
        st.setFlag('c5_reviewed');
        if ((p.result?.correct ?? 0) >= 5 && keyCount >= ENDING_RULES.truthEvidenceRequired) { st.setFlag('evidence_matched'); w.game.puzzleSolved('evidence_match'); w.ui.toast('Case complete', 'The evidence holds. The world will believe this.', 'check'); }
        else w.ui.toast('Case incomplete', `${p.result?.correct ?? 0}/6 claims proven · ${keyCount} key evidence. It may not be enough.`, 'journal');
      } });
    const lever = MeshBuilder.CreateBox('master_switch', { width: 0.18, height: 0.7, depth: 0.18 }, s); lever.position = V(hx + 2.75, hy + 1.3, hz - 0.6); lever.material = w.mats.plain('leverRed', new Color3(0.6, 0.06, 0.04), 0.4, 0.5);
    w.interactions.register({ id: 'c5_master', meshes: [lever as Mesh], prompt: 'Use the master switch', enabled: () => !st.is('ending_chosen'),
      onInteract: async () => {
        if (!st.is('c5_aligned')) { w.ui.toast('Master switch', 'Nothing to switch — the carrier isn\'t aligned yet.', 'lock'); return; }
        if (!st.is('c5_reviewed')) { const go = await w.ui.confirm('Use the switch now?', 'You haven\'t reviewed the evidence at the console. Some outcomes may be unavailable.', 'Continue', 'Not yet'); if (!go) return; st.setFlag('c5_reviewed'); }
        await w.game.dialogue.play('c5_decision_intro');
        const choice = st.flag('ending_choice') as EndingId | undefined;
        if (!choice) return;
        st.setFlag('ending_chosen'); w.audio.play('switch');
        w.player.addShake(0.6); w.atmo.strike(1, 0.1);
        await w.game.completeChapter(5);
        await w.game.playEnding(choice);
      } });

    bounds(w, -45, 45, -14, 142);
  },

  spawn(w) { const t = w.terrain!; return { pos: V(0, t.height(0, -5) + 0.2, -5), yaw: 0 }; },

  async onStart(w, first) { if (first) w.ui.toast('Uplink', 'The uplink window is closing. Get to the tower.', 'radio'); },

  async radioAction(w) {
    w.audio.play('cine_signal', { volume: 0.5 });
    w.ui.toast('Radio', 'Danny\'s voice, over and over. You switch it off.', 'radio');
  },
};
