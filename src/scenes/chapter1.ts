import { Color3, MeshBuilder, Vector3 } from '@babylonjs/core';
import type { ChapterModule } from './types';
import type { World } from '../engine/World';
import { Terrain } from '../environments/Terrain';
import { Vegetation } from '../environments/Vegetation';
import { FrequencyPuzzle } from '../puzzles/FrequencyPuzzle';
import { distToPolyline, rng } from '../utils/math';
import { tween } from '../interaction/InteractionSystem';
import { V, bounds, buildCar, lantern, puzzleEnv, sign, storm, interiorLight } from './common';

/**
 * Chapter 1 — The Arrival. Storm-lashed mountain road: car breakdown, ranger checkpoint, abandoned
 * cabin, a lantern-marked forest trail and the overlook above Hollow Pines.
 */
const ROAD: [number, number][] = [[0, -90], [0, -10], [4, 30], [12, 70], [8, 110], [-6, 150], [-12, 200]];
const TRAIL: [number, number][] = [[-30, 112], [-44, 128], [-52, 150], [-60, 172], [-70, 196], [-72, 206]];
const CAR = { x: 0.6, z: 0, yaw: 0.02 };
const HUT = { x: 22, z: 70 };
const CABIN = { x: -24, z: 112 };
const OVERLOOK = { x: -72, z: 206 };

const base = (_x: number, z: number) => z * 0.08 - (z > 212 ? (z - 212) * 0.9 : 0);

function radioPuzzle(w: World) {
  return new FrequencyPuzzle(puzzleEnv(w), 'radio_repair', 'Portable Radio', 'Tune to the distress carrier', [
    { label: 'CARRIER', targetFreq: 3.4, targetAmp: 0.62 },
    { label: 'VOICE', targetFreq: 5.1, targetAmp: 0.4 },
  ], false, ['Match the dotted ghost wave. Frequency changes how many peaks you see; amplitude changes their height.', 'Carrier is about 3.4 cycles; voice band about 5.1 with a lower amplitude.'], () => w.audio.play('amb_static', { volume: 0.3 }));
}

async function solveRadio(w: World) {
  w.state.removeItem('fuse');
  w.state.setFlag('radio_repaired');
  w.game.collectEvidence('ev_transmission');
  w.audio.play('radio_tune');
  await w.game.dialogue.play('c1_radio_fixed');
}

export const chapter1: ChapterModule = {
  n: 1,
  music: 'music_forest',
  ambience: ['amb_rain', 'amb_wind', 'amb_forest'],
  grade: 'storm',
  outdoor: true,
  fog: 0.016,
  tip: 'Hold Shift to sprint, but watch your stamina. The flashlight drains batteries — switch it off when you can see.',
  models: ['deadTree', 'stump', 'fern', 'grass', 'branches', 'mossRocks', 'boulder', 'shrub', 'coveredCar', 'tyre', 'streetLamp', 'roadBarrier', 'utilityBox',
    'woodenTable', 'woodenChair', 'bookshelf', 'bedFrame', 'drawerCabinet', 'rockingChair', 'radio', 'flashlight', 'lantern', 'medkit', 'toolbox', 'clipboard',
    'binder', 'notepads', 'barrel', 'crate', 'jerrycan', 'metalStool', 'shelf'],

  async build(w) {
    const s = w.scene; const st = w.state;
    w.atmo.setup({ hdri: 'nightClear', envIntensity: 0.5, fogDensity: 0.016, fogColor: new Color3(0.045, 0.05, 0.062), moonIntensity: 0.9, ambient: 0.24, skyTint: new Color3(0.06, 0.07, 0.095) });
    storm(w, 1, 9, 22);

    // ---------- terrain ----------
    const terrain = new Terrain({
      size: 560, resolution: 200, seed: 11, amplitude: 9, frequency: 0.012, center: [-30, 110], baseHeight: base,
      rim: { start: 0.62, height: 70 },
      flatten: [
        { pts: ROAD, width: 10, falloff: 7 },
        { pts: TRAIL, width: 3.4, falloff: 4 },
        { pts: [[HUT.x - 4, HUT.z], [HUT.x + 4, HUT.z]], width: 9, falloff: 5 },
        { pts: [[CABIN.x - 5, CABIN.z], [CABIN.x + 6, CABIN.z]], width: 12, falloff: 5 },
        { pts: [[OVERLOOK.x - 4, OVERLOOK.z - 3], [OVERLOOK.x + 4, OVERLOOK.z - 3]], width: 8, falloff: 4 },
      ],
    });
    w.terrain = terrain;
    const H = (x: number, z: number) => terrain.height(x, z);
    const G = (x: number, z: number, dy = 0) => V(x, H(x, z) + dy, z);
    terrain.build(s, w.mats.surface('forestGround', { uScale: 1, vScale: 1, wet: 0.35 }));
    const road = terrain.ribbon(s, ROAD, 7, w.mats.surface('asphalt', { wet: 0.75 }), { uvScale: 7, surface: 'asphalt', name: 'road' });
    road.checkCollisions = false;
    terrain.ribbon(s, TRAIL, 2.2, w.mats.surface('mudLeaves', { wet: 0.5 }), { uvScale: 3, surface: 'mud', name: 'trail', lift: 0.03 });
    // road markings: dashed centre line
    const lineMat = w.mats.plain('roadLine', new Color3(0.75, 0.7, 0.5), 0.6, 0);
    for (let i = 0; i < ROAD.length - 1; i++) {
      const [ax, az] = ROAD[i], [bx, bz] = ROAD[i + 1]; const L = Math.hypot(bx - ax, bz - az);
      for (let d = 2; d < L; d += 7) { const t = d / L, x = ax + (bx - ax) * t, z = az + (bz - az) * t; const m = MeshBuilder.CreateGround('dash', { width: 0.14, height: 2.6 }, s); m.position = G(x, z, 0.06); m.rotation.y = Math.atan2(bx - ax, bz - az); m.material = lineMat; m.isPickable = false; }
    }

    // ---------- forest ----------
    const clear = (x: number, z: number) => distToPolyline(x, z, ROAD).d > 8 && distToPolyline(x, z, TRAIL).d > 3.5
      && Math.hypot(x - HUT.x, z - HUT.z) > 9 && Math.hypot(x - CABIN.x, z - CABIN.z) > 11 && Math.hypot(x - OVERLOOK.x, z - OVERLOOK.z) > 8 && z < 214;
    const q = w.gfxSettings.vegetationDensity;
    const trees = w.veg.forest(Math.round(1500 * q), (r) => { const x = -170 + r() * 290, z = -100 + r() * 316; return clear(x, z) ? G(x, z) : null; }, { seed: 7, deadRatio: 0.08 });
    trees.forEach((t) => w.addCaster(t));
    Vegetation.treeColliders(s, w.veg.planted.filter((p) => distToPolyline(p.x, p.z, ROAD).d < 30 || distToPolyline(p.x, p.z, TRAIL).d < 20 || Math.hypot(p.x - CABIN.x, p.z - CABIN.z) < 30));
    // ground cover (thin instances)
    const r = rng(21);
    const scatter = (key: Parameters<typeof w.assets.scatter>[0], n: number, minS: number, maxS: number, near?: (x: number, z: number) => boolean) => {
      const pl = [];
      for (let i = 0, tries = 0; i < n && tries < n * 10; tries++) { const x = -120 + r() * 220, z = -70 + r() * 280; if (!clear(x, z) && !(near?.(x, z))) continue; if (near && !near(x, z)) continue; pl.push({ x, y: H(x, z), z, rotY: r() * 6.28, scale: minS + r() * (maxS - minS) }); i++; }
      w.assets.scatter(key, pl);
    };
    const nearWalk = (x: number, z: number) => clear(x, z) && (distToPolyline(x, z, ROAD).d < 40 || distToPolyline(x, z, TRAIL).d < 25);
    scatter('fern', Math.round(700 * q), 0.8, 1.5, nearWalk);
    scatter('grass', Math.round(900 * q), 0.8, 1.6, nearWalk);
    scatter('branches', Math.round(160 * q), 0.6, 1.1, nearWalk);
    scatter('shrub', Math.round(220 * q), 0.7, 1.4, nearWalk);
    // mossRocks is a whole ~8 x 7 m rock set: keep it small and well away from paths and buildings
    scatter('mossRocks', Math.round(70 * q), 0.35, 0.8, (x, z) => nearWalk(x, z) && distToPolyline(x, z, ROAD).d > 12 && distToPolyline(x, z, TRAIL).d > 8
      && Math.hypot(x - CABIN.x, z - CABIN.z) > 18 && Math.hypot(x - HUT.x, z - HUT.z) > 15);
    for (let i = 0; i < 14; i++) { const x = -100 + r() * 180, z = -50 + r() * 250; if (clear(x, z)) w.place('boulder', G(x, z, -0.3), { rotY: r() * 6, scale: 1 + r() * 1.6 }); }
    for (let i = 0; i < 18; i++) { const x = -100 + r() * 180, z = -50 + r() * 250; if (clear(x, z)) w.place(r() < 0.5 ? 'deadTree' : 'stump', G(x, z), { rotY: r() * 6, scale: 0.9 + r() * 0.6 }); }

    // ---------- the car ----------
    const car = buildCar(w, G(CAR.x, CAR.z, 0.0), CAR.yaw);
    const exited = () => st.is('car_exited');
    car.beams.forEach((b) => (b.intensity = exited() ? 18 : 40));
    let hazard = false;
    w.onUpdate(() => { const t = performance.now() / 1000; const on = Math.sin(t * 5.5) > 0 && exited(); if (on !== hazard) { hazard = on; car.tailMat.emissiveColor.set(on ? 2.4 : 0.6, on ? 0.6 : 0.04, on ? 0.05 : 0.02); } });
    if (exited()) car.doorHinge.rotation.y = -1.1;
    // driver door interaction (exit), then fuse panel under dash
    w.interactions.register({
      id: 'car_door', meshes: [car.door, car.doorGlass],
      prompt: () => (!exited() ? 'Open the driver\'s door' : !st.has('fuse') && !st.is('radio_repaired') && st.is('radio_taken') ? 'Take fuse from the fuse panel' : 'Car door'),
      enabled: () => !exited() || (st.is('radio_taken') && !st.has('fuse') && !st.is('radio_repaired')),
      onInteract: async () => {
        if (!exited()) {
          w.audio.play('door_close');
          await tween(car.doorHinge, 'rotation.y', -1.1, 0.8, s);
          st.setFlag('car_exited');
          w.player.seat = null;
          const out = car.root.position.add(new Vector3(-2.0, 0.1, 0.3));
          w.player.teleport(G(out.x, out.z, 0.1), w.player.yaw, 0);
        } else {
          w.audio.play('item_pickup'); st.addItem('fuse'); w.ui.toast('Item', 'Glass fuse (2A)', 'fuse');
          await w.game.dialogue.play('c1_fuse');
        }
      },
    });
    // trunk: flashlight + toolbox battery
    let trunkOpen = st.has('flashlight');
    if (trunkOpen) car.trunkHinge.rotation.x = -1.2;
    w.interactions.register({
      id: 'car_trunk', meshes: [car.trunk], prompt: () => (trunkOpen ? 'Trunk' : 'Open the trunk'), enabled: () => !trunkOpen,
      onInteract: async () => { trunkOpen = true; w.audio.play('drawer_open'); await tween(car.trunkHinge, 'rotation.x', -1.2, 0.9, s); },
    });
    const trunkBase = car.root.position.add(Vector3.TransformNormal(V(0, 0.95, -1.75), car.root.getWorldMatrix()));
    w.pickup({ id: 'c1_flashlight', item: 'flashlight', model: 'flashlight', pos: trunkBase.add(V(-0.35, 0.05, 0)), rotY: 1.2, scale: 1.1, prompt: 'Take the flashlight', onPick: () => { st.run.flashlightOn = true; void w.game.dialogue.play('c1_flashlight'); } });
    const tb = w.place('toolbox', trunkBase.add(V(0.35, 0.02, 0)), { rotY: 0.2, scale: 0.8, collider: false, pickable: true, unique: true });
    w.pickup({ id: 'c1_battery_1', flag: 'c1_battery_1', item: 'battery', mesh: tb, pos: tb.position, prompt: 'Search the toolbox' });
    w.place('jerrycan', G(CAR.x - 1.6, CAR.z - 3.2), { rotY: 0.6, scale: 0.9 });
    // the abandoned car of someone who came before
    w.place('coveredCar', G(-6.5, 46), { rotY: 0.35 });
    w.place('tyre', G(-4.8, 43.5, 0.05), { rot: V(1.4, 0.3, 0), scale: 1 });

    // ---------- roadside ----------
    const ub = w.place('utilityBox', G(10.5, 36), { rotY: -Math.PI / 2, scale: 1, pickable: true, unique: true });
    w.pickup({ id: 'c1_battery_2', flag: 'c1_battery_2', item: 'battery', mesh: ub, pos: ub.position, prompt: 'Search the utility box' });
    w.pickup({ id: 'c1_battery_extra', item: 'battery', model: 'clipboard', pos: G(-9, 24, 0.02), extra: true, prompt: 'Take spare battery' });
    for (const [x, z, ry] of [[7.8, 30, 0], [14.5, 66, 0.1], [10.8, 100, -0.1], [-3.5, 146, -0.3]] as const) w.place('streetLamp', G(x, z), { rotY: ry + Math.PI / 2 });
    w.pointLight('roadLamp', G(12.8, 66, 5.6), new Color3(1, 0.72, 0.42), 4, 18, { flicker: 0.5 });
    // barriers + sign before the checkpoint
    for (const dx of [-2.6, 0, 2.6]) w.place('roadBarrier', G(10.6 + dx, 60), { rotY: 0.18 });
    sign(w, 'c1_sign', G(16, 58, 1.6), Math.PI + 0.2, ['ROAD CLOSED', 'Meridian Utilities — Hollow Pines Ridge', 'Authorised vehicles only'], [2.2, 1.0], '#5a1a12', '#efe2c4');
    w.place('barrel', G(16.5, 61), {}); w.place('crate', G(17.8, 61.8), { rotY: 0.4 });

    // ---------- ranger checkpoint ----------
    const hut = w.buildings.build({ name: 'hut', x: HUT.x, z: HUT.z, y: H(HUT.x, HUT.z) + 0.35, w: 5, d: 4.4, h: 2.8, wall: 'planks', interiorWall: 'planks', floor: 'deck', roof: 'flat', roofMat: 'corrugated', foundation: 0.35,
      openings: [{ side: 'w', offset: 0.6, width: 1, height: 2.1, kind: 'door' }, { side: 'w', offset: -1.2, width: 1.1, height: 0.9, sill: 1.0, kind: 'window' }, { side: 'n', offset: 0, width: 1.4, height: 0.9, sill: 1.0, kind: 'window' }] });
    const hy = H(HUT.x, HUT.z) + 0.35;
    const hd = hut.doorways[0];
    w.door({ id: 'c1_hut', pos: hd.pos, rotY: hd.rotY, tex: 'cabinetWood', swing: -1 });
    w.place('woodenTable', V(HUT.x + 1.2, hy, HUT.z + 0.8), { rotY: 0 });
    w.place('woodenChair', V(HUT.x + 0.4, hy, HUT.z + 0.4), { rotY: 1.2 });
    w.place('shelf', V(HUT.x + 2.1, hy, HUT.z - 1.6), { rotY: Math.PI });
    w.place('metalStool', V(HUT.x - 1.4, hy, HUT.z - 1.3));
    sign(w, 'c1_rangerSign', V(HUT.x - 2.62, hy + 2.35, HUT.z + 1.2), -Math.PI / 2, ['RANGER POST 4'], [1.4, 0.35], '#26301f', '#d9d3b5');
    const tableTop = V(HUT.x + 1.2, hy + 0.78, HUT.z + 0.8);
    interiorLight(w, 'hutLamp', V(HUT.x, hy + 2.6, HUT.z), new Color3(1, 0.8, 0.55), 2.2, 8, undefined, 0.6);
    const radioNode = w.place('radio', tableTop.add(V(0.1, 0, 0)), { rotY: -Math.PI / 2, scale: 1, collider: false, pickable: true, unique: true });
    w.document('c1_ranger_log', 'ev_ranger_log', 'clipboard', tableTop.add(V(-0.45, 0.01, -0.2)), 0.3);
    w.interactions.registerNode(radioNode, {
      id: 'c1_radio', prompt: () => (!st.is('radio_taken') ? 'Take the portable radio' : 'Radio'), enabled: () => !st.is('radio_taken'),
      onInteract: async () => { radioNode.setEnabled(false); st.addItem('radio'); st.setFlag('radio_taken'); w.audio.play('item_pickup'); w.ui.toast('Item', 'Portable radio', 'radio'); await w.game.dialogue.play('c1_radio_found'); },
    });
    if (st.is('radio_taken')) radioNode.setEnabled(false);
    // repair bench (alternative to inventory use)
    const bench = MeshBuilder.CreateBox('c1_bench', { width: 0.9, height: 0.06, depth: 0.5 }, s); bench.position = V(HUT.x + 1.2, hy + 0.8, HUT.z + 0.8); bench.isVisible = false;
    w.puzzleStation('radio_repair', bench, 'Repair the radio', () => radioPuzzle(w), () => solveRadio(w), { requires: () => (!st.has('radio') ? 'You need the radio.' : !st.has('fuse') ? 'The radio needs a replacement fuse.' : null) });

    // ---------- cabin ----------
    const cy = H(CABIN.x, CABIN.z);
    const cabin = w.buildings.build({ name: 'cabin', x: CABIN.x, z: CABIN.z, y: cy + 0.5, w: 8, d: 6.5, h: 2.9, wall: 'planks', interiorWall: 'plaster', floor: 'floorPlanks', roof: 'gable', roofMat: 'roofTiles', foundation: 0.5,
      openings: [{ side: 'e', offset: 0, width: 1, height: 2.1, kind: 'door' }, { side: 'e', offset: -2, width: 1.1, height: 1, sill: 0.95, kind: 'window' }, { side: 's', offset: 1.5, width: 1.2, height: 1, sill: 0.95, kind: 'window' }, { side: 'w', offset: 0, width: 1, height: 2.1, kind: 'door' }, { side: 'n', offset: -2, width: 1.2, height: 1, sill: 0.95, kind: 'window' }] });
    const fy = cy + 0.5;
    const [eDoor, wDoor] = [cabin.doorways.find((d) => d.side === 'e')!, cabin.doorways.find((d) => d.side === 'w')!];
    w.buildings.stairs('cabin_steps', V(CABIN.x + 4.6, cy, CABIN.z), 0.5, 1.2, 1.6, -Math.PI / 2, 'deck');
    w.buildings.block('cabin_porch', [2.2, 0.12, 4], V(CABIN.x + 5.1, fy - 0.06, CABIN.z), 'deck', { surface: 'wood' });
    w.door({ id: 'c1_cabin', pos: eDoor.pos, rotY: eDoor.rotY, lockedBy: 'cabinKey', lockedDialogue: 'c1_cabin_locked', tex: 'cabinetWood', onOpen: () => w.state.setFlag('c1_cabin_opened') });
    w.door({ id: 'c1_cabin_back', pos: wDoor.pos, rotY: wDoor.rotY, lockedUntil: () => st.is('cabin_entered'), lockedText: 'Bolted from inside', tex: 'cabinetWood' });
    // spare key under a mossy rock by the porch
    const keyRock = w.place('mossRocks', G(CABIN.x + 6.8, CABIN.z - 2.6), { scale: 0.7, collider: false, pickable: true, unique: true });
    w.pickup({ id: 'c1_cabin_key', item: 'cabinKey', mesh: keyRock, pos: keyRock.position, prompt: 'Lift the rock' });
    lantern(w, V(CABIN.x + 4.6, fy + 2.3, CABIN.z + 1.6), true);
    w.place('rockingChair', V(CABIN.x + 5.4, fy, CABIN.z - 1.2), { rotY: -Math.PI / 2 });
    w.place('barrel', G(CABIN.x + 4.5, CABIN.z + 3.8));
    // interior
    w.place('woodenTable', V(CABIN.x + 0.5, fy, CABIN.z + 1), {});
    w.place('woodenChair', V(CABIN.x - 0.4, fy, CABIN.z + 1.2), { rotY: 1.5 });
    w.place('woodenChair', V(CABIN.x + 1.4, fy, CABIN.z + 0.6), { rotY: -1.4 });
    w.place('bedFrame', V(CABIN.x - 2.6, fy, CABIN.z - 1.6), { rotY: Math.PI / 2 });
    w.place('bookshelf', V(CABIN.x - 3.65, fy, CABIN.z + 1.6), { rotY: Math.PI / 2 });
    w.place('drawerCabinet', V(CABIN.x + 2.9, fy, CABIN.z - 2.7), { rotY: Math.PI });
    w.place('binder', V(CABIN.x + 0.2, fy + 0.78, CABIN.z + 1.2), { collider: false, rotY: 0.7 });
    interiorLight(w, 'cabinLamp', V(CABIN.x, fy + 2.5, CABIN.z), new Color3(1, 0.7, 0.45), 2.5, 9, () => st.is('cabin_entered'), 0.3);
    w.document('c1_note', 'ev_hunter_note', 'notepads', V(CABIN.x + 0.7, fy + 0.79, CABIN.z + 0.85), 0.4);
    w.pickup({ id: 'c1_medkit', flag: 'c1_medkit', item: 'medkit', model: 'medkit', pos: V(CABIN.x + 2.9, fy + 0.95, CABIN.z - 2.7), rotY: 0.2, scale: 0.8 });
    w.pickup({ id: 'c1_battery_cabin', item: 'battery', model: 'clipboard', pos: V(CABIN.x - 3.5, fy + 0.9, CABIN.z + 1.6), extra: true, prompt: 'Take battery' });
    w.trigger({ id: 'c1_cabin_enter', pos: V(CABIN.x + 0.5, fy, CABIN.z), radius: 2.6, onEnter: async () => { st.setFlag('cabin_entered'); await w.game.dialogue.play('c1_cabin_enter'); } });

    // ---------- forest trail ----------
    const pathPts: [number, number][] = [[-46, 131], [-58, 168], [-71, 201]];
    pathPts.forEach(([x, z], i) => {
      const id = `c1_path_${i + 1}`;
      w.place('stump', G(x + 1.6, z), { scale: 0.8 });
      lantern(w, G(x + 1.6, z, 0.62), true);
      w.trigger({ id, pos: G(x, z), radius: 5, when: () => st.is('mission:m1_note'), onEnter: () => { st.setFlag(id); w.audio.play('radio_voice', { position: G(x - 8, z, 2), volume: 0.4 }); } });
    });
    // the Echo voice on the trail
    w.trigger({ id: 'c1_echo', pos: G(-55, 160), radius: 6, when: () => st.is('mission:m1_note'), onEnter: async () => {
      w.player.flashlightFlicker = 0.8; w.audio.play('cine_signal', { volume: 0.6 });
      await w.game.dialogue.play('c1_echo'); w.player.flashlightFlicker = 0;
    } });
    // overlook: village lights in the valley, the tower on the far ridge
    const ox = OVERLOOK.x, oz = OVERLOOK.z;
    w.buildings.block('overlook_rail', [5, 1, 0.12], G(ox, oz + 3.5, 0.5), 'planks', { collide: true });
    const winMat = w.mats.plain('villageWindow', new Color3(1, 0.7, 0.35), 0.5, 0, { emissive: new Color3(2.2, 1.3, 0.55) });
    const houseMat = w.mats.surface('planks', { tint: new Color3(0.5, 0.5, 0.55) });
    const vr = rng(5);
    for (let i = 0; i < 22; i++) {
      const x = ox - 70 + vr() * 140, z = oz + 70 + vr() * 80, y = H(x, z);
      const hgt = 4 + vr() * 3;
      const b = MeshBuilder.CreateBox('vh', { width: 6 + vr() * 4, height: hgt, depth: 6 + vr() * 3 }, s); b.position = V(x, y + hgt / 2, z); b.rotation.y = vr() * 0.6; b.material = houseMat; b.isPickable = false;
      if (vr() < 0.45) { const win = MeshBuilder.CreatePlane('vw', { width: 1, height: 0.8 }, s); win.position = V(x, y + 1.6, z - 3.6); win.rotation.y = Math.PI; win.material = winMat; win.isPickable = false; }
    }
    const towerBase = G(ox + 40, oz + 190);
    const tower = MeshBuilder.CreateCylinder('farTower', { diameterTop: 0.6, diameterBottom: 4, height: 60, tessellation: 4 }, s); tower.position = towerBase.add(V(0, 30, 0)); tower.material = w.mats.plain('towerDark', new Color3(0.05, 0.05, 0.06), 0.8, 0.4); tower.isPickable = false;
    const tl = MeshBuilder.CreateSphere('towerLight', { diameter: 1.2 }, s); tl.position = towerBase.add(V(0, 61, 0)); tl.material = w.mats.plain('towerRed', new Color3(1, 0.1, 0.05), 0.5, 0, { emissive: new Color3(6, 0.4, 0.2) });
    w.onUpdate(() => tl.setEnabled(Math.sin(performance.now() / 600) > 0.2));
    w.trigger({ id: 'c1_overlook', pos: G(ox, oz), radius: 4, when: () => st.is('mission:m1_path'), onEnter: async () => {
      st.setFlag('c1_overlook');
      const eye = G(ox, oz, 1.7);
      await w.cine.play({ shots: [
        { path: [eye, eye.add(V(0, 1, 4)), eye.add(V(-4, 3, 12))], target: [G(ox, oz + 120, 0), G(ox + 10, oz + 120, 0), towerBase.add(V(0, 50, 0))], duration: 9, dialogue: 'c1_village' },
      ], fadeIn: false, fadeOut: true });
      await w.game.completeChapter(1);
    } });

    bounds(w, -115, 62, -80, OVERLOOK.z + 6);
    // back of the road (behind the car) is blocked by a fallen tree
    w.place('deadTree', G(1, -26), { rot: V(0, 0.4, Math.PI / 2 - 0.1), scale: 1.5 });
    w.blocker('c1_backblock', G(0, -27), [16, 8, 2]);

    // seated in the car at the start
    if (!exited()) w.player.seat = { pos: car.root.position.add(V(-0.42, 0.25, -0.15)), eye: 1.08 };
  },

  spawn(w) {
    const t = w.terrain!; const st = w.state;
    if (!st.is('car_exited')) return { pos: V(CAR.x - 0.42, t.height(CAR.x, CAR.z) + 0.25, CAR.z - 0.15), yaw: 0 };
    return { pos: V(CAR.x - 2, t.height(CAR.x - 2, CAR.z + 0.3) + 0.1, CAR.z + 0.3), yaw: 0.1 };
  },

  async onStart(w, first) {
    if (!first || w.state.is('car_exited')) return;
    const t = w.terrain!;
    const G = (x: number, z: number, dy = 0) => V(x, t.height(x, z) + dy, z);
    const carPos = G(CAR.x, CAR.z);
    w.audio.play('cine_engine_fail', { position: carPos, volume: 0.8 });
    await w.cine.play({ shots: [
      { path: [G(-14, 90, 30), G(-6, 50, 18), G(-3, 20, 9)], target: [G(4, 30, 0), G(2, 10, 0), carPos], duration: 8, dialogue: 'c1_opening_radio' },
      { path: [G(5, 10, 2.2), G(4.2, 6, 1.6), G(2.8, 4, 1.4)], target: [carPos.add(V(0, 0.8, 0)), carPos.add(V(0, 0.8, 0)), carPos.add(V(0, 0.9, 0))], duration: 5, shake: 0.15 },
      { path: [carPos.add(V(-0.42, 1.2, -0.15)), carPos.add(V(-0.42, 1.2, -0.13))], target: [carPos.add(V(-0.3, 1.1, 6)), carPos.add(V(0.4, 1.0, 6))], duration: 4, fov: 1.0, dialogue: 'c1_breakdown' },
    ], fadeIn: true, fadeOut: false });
  },

  async radioAction(w) {
    const st = w.state;
    if (!st.is('radio_repaired')) {
      if (!st.has('fuse')) { w.ui.toast('Radio', 'Dead. The fuse holder is empty.', 'radio'); return; }
      w.game.setGameplayPaused(true, 'puzzle');
      const ok = await radioPuzzle(w).open();
      w.game.setGameplayPaused(false, 'puzzle');
      if (ok) { w.game.puzzleSolved('radio_repair'); await solveRadio(w); }
      return;
    }
    w.audio.play('amb_static', { volume: 0.5 });
    w.ui.toast('Radio', 'Only static… and under it, something like breathing.', 'radio');
  },
};
