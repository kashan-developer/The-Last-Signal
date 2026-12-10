import { Color3, MeshBuilder, TransformNode } from '@babylonjs/core';
import type { ChapterModule } from './types';
import { Terrain } from '../environments/Terrain';
import { Vegetation } from '../environments/Vegetation';
import { GeneratorPuzzle } from '../puzzles/GeneratorPuzzle';
import { KeypadPuzzle } from '../puzzles/KeypadPuzzle';
import { distToPolyline, rng } from '../utils/math';
import { tween } from '../interaction/InteractionSystem';
import { V, bounds, lantern, puzzleEnv, sign, storm, interiorLight, steam } from './common';
import type { BuildingSpec } from '../environments/Buildings';

/**
 * Chapter 2 — The Empty Village. Hollow Pines main street: two cottages, the general store, the
 * community hall (lockbox), the generator shed and the relay station with the hidden hatch.
 */
const STREET: [number, number][] = [[0, -30], [0, 20], [2, 70], [0, 132]];
const LOTS = {
  houseA: { x: -13, z: 18 }, houseB: { x: 14, z: 36 }, store: { x: -13, z: 58 }, hall: { x: 15, z: 80 },
  shed: { x: -12, z: 104 }, station: { x: 12, z: 122 },
};
const HATCH = { x: 12, z: 131.2 };

export const chapter2: ChapterModule = {
  n: 2,
  music: 'music_village',
  ambience: ['amb_rain', 'amb_wind', 'amb_mystery'],
  grade: 'village',
  outdoor: true,
  fog: 0.02,
  tip: 'Documents you read are stored in the Journal (J). Codes and clues stay there — you never need to memorise them.',
  models: ['deadTree', 'fern', 'grass', 'branches', 'mossRocks', 'shrub', 'stump', 'coveredCar', 'tyre', 'streetLamp', 'utilityBox', 'shutterDoor', 'woodenTable', 'woodenChair',
    'bookshelf', 'bedFrame', 'drawerCabinet', 'rockingChair', 'shelf', 'steelShelves', 'cashRegister', 'generator', 'powerBox', 'radio', 'television',
    'cassette', 'lantern', 'medkit', 'binder', 'notepads', 'clipboard', 'barrel', 'crate', 'jerrycan', 'toolbox', 'officeDesk', 'metalRack', 'pipes', 'wallLamp'],

  async build(w) {
    const s = w.scene; const st = w.state;
    w.atmo.setup({ hdri: 'nightMoon', envIntensity: 0.5, fogDensity: 0.02, fogColor: new Color3(0.05, 0.055, 0.065), moonIntensity: 0.9, ambient: 0.24, skyTint: new Color3(0.065, 0.07, 0.09) });
    storm(w, 0.8, 12, 26);
    const power = () => st.is('power_on');

    const pads = Object.values(LOTS).map((l) => ({ pts: [[l.x - 6, l.z], [l.x + 6, l.z]] as [number, number][], width: 14, falloff: 6, height: 0 }));
    const terrain = new Terrain({
      size: 420, resolution: 170, seed: 4, amplitude: 7, frequency: 0.015, center: [0, 60], rim: { start: 0.45, height: 60 },
      baseHeight: (x) => Math.max(0, Math.abs(x) - 30) * 0.35,
      flatten: [{ pts: STREET, width: 12, falloff: 6, height: 0 }, ...pads, { pts: [[HATCH.x - 3, HATCH.z], [HATCH.x + 3, HATCH.z + 4]], width: 8, falloff: 4, height: 0 }],
    });
    w.terrain = terrain;
    const H = (x: number, z: number) => terrain.height(x, z);
    const G = (x: number, z: number, dy = 0) => V(x, H(x, z) + dy, z);
    terrain.build(s, w.mats.surface('grassPath', { wet: 0.4 }));
    terrain.ribbon(s, STREET, 7.5, w.mats.surface('asphalt', { wet: 0.8 }), { uvScale: 7, surface: 'asphalt', name: 'street' });
    for (const side of [-1, 1]) terrain.ribbon(s, STREET.map(([x, z]) => [x + side * 5, z] as [number, number]), 2, w.mats.surface('concreteFloor', { wet: 0.6 }), { uvScale: 2, surface: 'concrete', name: 'sidewalk', lift: 0.12 });

    // trees around the valley
    const r = rng(33);
    const clear = (x: number, z: number) => Math.abs(x) > 28 || z < -24 || z > 140;
    const trees = w.veg.forest(Math.round(900 * w.gfxSettings.vegetationDensity), (rr) => { const x = -150 + rr() * 300, z = -80 + rr() * 280; return clear(x, z) ? G(x, z) : null; }, { seed: 12 });
    trees.forEach((t) => w.addCaster(t));
    Vegetation.treeColliders(s, w.veg.planted.filter((p) => Math.abs(p.x) < 40 && p.z > -30 && p.z < 150));
    const pl = (n: number, near: (x: number, z: number) => boolean) => { const out = []; for (let i = 0, t = 0; i < n && t < n * 12; t++) { const x = -45 + r() * 90, z = -30 + r() * 175; if (!near(x, z)) continue; out.push({ x, y: H(x, z), z, rotY: r() * 6.28, scale: 0.7 + r() * 0.8 }); i++; } return out; };
    const yard = (x: number, z: number) => distToPolyline(x, z, STREET).d > 6.5 && !Object.values(LOTS).some((l) => Math.abs(x - l.x) < 6 && Math.abs(z - l.z) < 5.5) && Math.hypot(x - HATCH.x, z - HATCH.z) > 4;
    w.assets.scatter('grass', pl(Math.round(900 * w.gfxSettings.vegetationDensity), yard));
    w.assets.scatter('fern', pl(Math.round(250 * w.gfxSettings.vegetationDensity), yard));
    w.assets.scatter('shrub', pl(90, yard));
    w.assets.scatter('branches', pl(60, yard));

    // street furniture
    for (let z = 0; z <= 120; z += 24) for (const sx of [-1, 1]) {
      const x = sx * 6.4 + (z > 60 ? 1 : 0);
      w.place('streetLamp', G(x, z + (sx > 0 ? 12 : 0)), { rotY: sx > 0 ? Math.PI : 0 });
      w.pointLight('streetLight', G(x - sx * 1.4, z + (sx > 0 ? 12 : 0), 5.4), new Color3(1, 0.75, 0.45), 5, 18, { when: power, flicker: 0.15 });
    }
    w.place('coveredCar', G(-4.2, 30), { rotY: 0.1 });
    w.place('coveredCar', G(4.4, 96), { rotY: Math.PI - 0.15 });
    w.place('tyre', G(5.6, 49, 0.05), { rot: V(1.5, 0, 0.2) });
    for (const [x, z] of [[-6.5, 8], [7, 60], [-7, 88]]) w.place('barrel', G(x, z), { rotY: r() * 6 });
    sign(w, 'c2_welcome', G(-5.5, -18, 1.8), Math.PI, ['HOLLOW PINES', 'Pop. 212 · Est. 1911', 'Drive slowly — children at play'], [2.4, 1.1], '#2c3a2a', '#e8e0c8');
    w.trigger({ id: 'c2_arrive', pos: G(0, -6), radius: 6, onEnter: () => w.game.dialogue.play('c2_arrive') });

    const house = (name: string, lot: { x: number; z: number }, side: 'e' | 'w', spec: Partial<BuildingSpec> = {}) => {
      const b = w.buildings.build({ name, x: lot.x, z: lot.z, y: 0.3, w: 9, d: 7, h: 3, wall: 'brick', interiorWall: 'plaster', floor: 'floorPlanks', roof: 'gable', roofMat: 'roofTiles', foundation: 0.3,
        openings: [{ side, offset: 0, width: 1.05, height: 2.15, kind: 'door' }, { side, offset: 2.6, width: 1.2, height: 1.1, sill: 0.9, kind: 'window' }, { side, offset: -2.6, width: 1.2, height: 1.1, sill: 0.9, kind: 'window' }, { side: 'n', offset: 1.5, width: 1.2, height: 1.1, sill: 0.9, kind: 'window' }], ...spec });
      const d = b.doorways[0];
      const sx = side === 'e' ? 1 : -1;
      w.buildings.stairs(`${name}_steps`, V(lot.x + sx * 5.1, 0, lot.z), 0.3, 0.9, 1.6, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 'concreteFloor');
      return { b, d, fy: 0.3 };
    };

    // ---------- House A: the Lind family ----------
    const A = LOTS.houseA; const ha = house('houseA', A, 'e');
    w.door({ id: 'c2_houseA', pos: ha.d.pos, rotY: ha.d.rotY, startOpen: true, tex: 'cabinetWood', tint: new Color3(0.6, 0.75, 0.7) });
    w.place('woodenTable', V(A.x + 1, 0.3, A.z + 1.4)); w.place('woodenChair', V(A.x + 0.2, 0.3, A.z + 1.5), { rotY: 1.6 });
    w.place('bedFrame', V(A.x - 2.8, 0.3, A.z - 1.8), { rotY: Math.PI / 2 }); w.place('bookshelf', V(A.x - 4.15, 0.3, A.z + 1.8), { rotY: Math.PI / 2 });
    w.place('television', V(A.x + 3.5, 0.3, A.z - 2.8), { rotY: Math.PI }); w.place('rockingChair', V(A.x + 2.2, 0.3, A.z - 1), { rotY: -0.4 });
    w.document('c2_diary_mara', 'ev_diary_mara', 'binder', V(A.x - 2.6, 0.82, A.z - 1.6), 0.6);
    interiorLight(w, 'houseA_light', V(A.x, 2.9, A.z), new Color3(1, 0.82, 0.6), 2.4, 9, power, 0.2);
    w.trigger({ id: 'c2_house_1', pos: V(A.x, 0.3, A.z), radius: 3.2, onEnter: () => { st.setFlag('c2_house_1'); if (!st.is('c2_house_said')) { st.setFlag('c2_house_said'); void w.game.dialogue.play('c2_house'); } } });
    w.pickup({ id: 'c2_medkit_a', item: 'medkit', model: 'medkit', pos: V(A.x + 1.2, 1.1, A.z + 1.3), scale: 0.7, extra: true });

    // ---------- House B: Karl Voss ----------
    const B = LOTS.houseB; const hb = house('houseB', B, 'w');
    w.door({ id: 'c2_houseB', pos: hb.d.pos, rotY: hb.d.rotY, startOpen: true, tex: 'cabinetWood', tint: new Color3(0.75, 0.6, 0.5) });
    w.place('officeDesk', V(B.x + 2.8, 0.3, B.z + 2.2), { rotY: 0 }); w.place('woodenChair', V(B.x + 2.8, 0.3, B.z + 1.4), { rotY: Math.PI });
    w.place('radio', V(B.x + 3.2, 1.06, B.z + 2.3), { rotY: Math.PI, collider: false }); w.place('steelShelves', V(B.x + 4.1, 0.3, B.z - 1.5), { rotY: -Math.PI / 2 });
    w.place('bedFrame', V(B.x - 2.5, 0.3, B.z - 1.8), { rotY: Math.PI / 2 }); w.place('drawerCabinet', V(B.x - 4, 0.3, B.z + 2.3), { rotY: Math.PI / 2 });
    w.document('c2_diary_voss', 'ev_diary_voss', 'notepads', V(B.x + 2.6, 1.07, B.z + 2.1), 0.2);
    interiorLight(w, 'houseB_light', V(B.x, 2.9, B.z), new Color3(1, 0.8, 0.6), 2.4, 9, power, 0.25);
    w.trigger({ id: 'c2_house_2', pos: V(B.x, 0.3, B.z), radius: 3.2, onEnter: () => { st.setFlag('c2_house_2'); if (!st.is('c2_house_said')) { st.setFlag('c2_house_said'); void w.game.dialogue.play('c2_house'); } } });
    w.pickup({ id: 'c2_battery_b', item: 'battery', model: 'clipboard', pos: V(B.x + 4.1, 1.3, B.z - 1.5), prompt: 'Take battery' });

    // ---------- General store ----------
    const S = LOTS.store;
    const store = w.buildings.build({ name: 'store', x: S.x, z: S.z, y: 0.3, w: 10, d: 8, h: 3.4, wall: 'whitePlaster', interiorWall: 'plaster', floor: 'floorPlanks', roof: 'flat', roofMat: 'corrugated', foundation: 0.3,
      openings: [{ side: 'e', offset: 0, width: 1.6, height: 2.3, kind: 'door' }, { side: 'e', offset: 2.8, width: 2.2, height: 1.4, sill: 0.7, kind: 'window' }, { side: 'e', offset: -2.8, width: 2.2, height: 1.4, sill: 0.7, kind: 'window' }] });
    w.buildings.stairs('store_steps', V(S.x + 5.6, 0, S.z), 0.3, 0.9, 2, -Math.PI / 2, 'concreteFloor');
    sign(w, 'c2_storeSign', V(S.x + 5.12, 3.0, S.z), Math.PI / 2, ['LINDQVIST GENERAL STORE'], [4, 0.6], '#3a2a1a', '#f0d9a8');
    w.door({ id: 'c2_store', pos: store.doorways[0].pos, rotY: store.doorways[0].rotY, width: 1.5, startOpen: true, tex: 'cabinetWood' });
    for (let i = 0; i < 3; i++) w.place('steelShelves', V(S.x - 3.5 + i * 2.2, 0.3, S.z - 2.2), { rotY: 0 });
    w.place('shelf', V(S.x - 4.4, 0.3, S.z + 2.5), { rotY: Math.PI / 2 });
    w.place('woodenTable', V(S.x + 1.5, 0.3, S.z + 2.6), { scale: 1.2 }); w.place('cashRegister', V(S.x + 1.5, 1.2, S.z + 2.6), { rotY: Math.PI / 2, collider: false });
    w.document('c2_ledger', 'ev_store_ledger', 'binder', V(S.x + 0.9, 1.2, S.z + 2.5), 0.3);
    w.pickup({ id: 'c2_fuel', item: 'fuelCan', model: 'jerrycan', pos: V(S.x + 2.8, 0.3, S.z + 3.3), rotY: 0.5 });
    w.pickup({ id: 'c2_plug', item: 'sparkPlug', model: 'toolbox', pos: V(S.x - 1.3, 1.25, S.z - 2.2), scale: 0.6, prompt: 'Take spark plug from the toolbox' });
    w.pickup({ id: 'c2_store_battery', item: 'battery', model: 'clipboard', pos: V(S.x - 3.5, 1.25, S.z - 2.2), prompt: 'Take batteries', count: 2 });
    w.pickup({ id: 'c2_store_med', item: 'medkit', model: 'medkit', pos: V(S.x - 4.4, 1.1, S.z + 2.5), scale: 0.7 });
    interiorLight(w, 'store_light', V(S.x, 3.3, S.z), new Color3(0.85, 0.95, 1), 3, 10, power, 0.4);

    // ---------- Community hall ----------
    const L = LOTS.hall;
    const hall = w.buildings.build({ name: 'hall', x: L.x, z: L.z, y: 0.4, w: 12, d: 10, h: 4.2, wall: 'planks', wallTint: new Color3(0.55, 0.45, 0.4), interiorWall: 'plaster', floor: 'deck', roof: 'gable', roofMat: 'roofTiles', foundation: 0.4,
      openings: [{ side: 'w', offset: 0, width: 1.8, height: 2.4, kind: 'door' }, { side: 'w', offset: 3.2, width: 1.4, height: 1.6, sill: 0.9, kind: 'window' }, { side: 'w', offset: -3.2, width: 1.4, height: 1.6, sill: 0.9, kind: 'window' }, { side: 's', offset: 0, width: 2, height: 1.6, sill: 1, kind: 'window' }] });
    w.buildings.stairs('hall_steps', V(L.x - 6.7, 0, L.z), 0.4, 1.1, 2.4, Math.PI / 2, 'deck');
    w.door({ id: 'c2_hall', pos: hall.doorways[0].pos, rotY: hall.doorways[0].rotY, width: 1.7, startOpen: true, tex: 'cabinetWood' });
    for (let row = 0; row < 3; row++) for (let c = 0; c < 4; c++) w.place('woodenChair', V(L.x - 2 + row * 1.6, 0.4, L.z - 3 + c * 1.4 + (row % 2) * 0.2), { rotY: -Math.PI / 2 + (r() - 0.5) * 1.2, collider: c % 2 === 0 });
    w.place('woodenTable', V(L.x + 4, 0.4, L.z), { rotY: Math.PI / 2, scale: 1.2 });
    const board = MeshBuilder.CreateBox('noticeBoard', { width: 1.6, height: 1.1, depth: 0.05 }, s); board.position = V(L.x + 5.9, 1.8, L.z + 2.5); board.rotation.y = Math.PI / 2; board.material = w.mats.surface('cabinetWood');
    sign(w, 'c2_notice', V(L.x + 5.86, 1.8, L.z + 2.5), -Math.PI / 2, ['VILLAGE MEETING — OCT 16', 'Attendance mandatory', 'THEY TOOK EVERYONE WHO CAME'], [1.4, 0.9], '#e9e2cf', '#2b2621');
    w.interactions.registerNode(board, { id: 'c2_noticeboard', prompt: 'Read the notice board', onInteract: async () => { w.audio.play('paper'); w.game.collectEvidence('ev_hall_notice'); await w.game.screens.readDocument('ev_hall_notice'); } });
    // lockbox keypad on the wall
    const lockbox = MeshBuilder.CreateBox('lockbox', { width: 0.4, height: 0.5, depth: 0.15 }, s); lockbox.position = V(L.x + 5.85, 1.4, L.z - 2.8); lockbox.rotation.y = Math.PI / 2; lockbox.material = w.mats.surface('blueMetal');
    w.puzzleStation('hall_lockbox', lockbox, 'Open the lockbox', () => new KeypadPuzzle(puzzleEnv(w), 'hall_lockbox', 'Wall Lockbox', 'Four-digit code', '0712', ['Mara\'s diary mentions the code.', 'Her birthday: the twelfth of July.'], 'A small steel lockbox with a numeric keypad. A label reads "STATION SPARE".'), async () => {
      st.addItem('stationKey'); w.audio.play('key_pickup'); w.ui.toast('Item', 'Relay station key', 'key');
    });
    interiorLight(w, 'hall_light', V(L.x, 4, L.z), new Color3(1, 0.85, 0.65), 3, 12, power, 0.5);
    lantern(w, V(L.x + 4, 1.25, L.z + 0.5), !power());

    // ---------- Generator shed ----------
    const D = LOTS.shed;
    w.buildings.build({ name: 'shed', x: D.x, z: D.z, y: 0.15, w: 6, d: 5, h: 2.8, wall: 'corrugated', interiorWall: 'corrugated', floor: 'concreteFloor', roof: 'flat', roofMat: 'rustyMetal', foundation: 0.15, surface: 'metal',
      openings: [{ side: 'e', offset: 0, width: 2.6, height: 2.4, kind: 'door' }] });
    const gen = w.place('generator', V(D.x - 0.6, 0.15, D.z), { rotY: Math.PI / 2, scale: 1.3, pickable: true, unique: true });
    w.place('barrel', V(D.x - 2.2, 0.15, D.z + 1.8)); w.place('metalRack', V(D.x + 0.8, 0.15, D.z + 2.1), { rotY: Math.PI });
    w.place('powerBox', V(D.x - 2.85, 1.2, D.z - 1.4), { rotY: Math.PI / 2, collider: false });
    w.trigger({ id: 'c2_gen_found', pos: V(D.x + 2, 0, D.z), radius: 4, onEnter: async () => { st.setFlag('c2_generator_found'); await w.game.dialogue.play('c2_generator_found'); } });
    w.puzzleStation('generator', gen, 'Start the generator', () => new GeneratorPuzzle(puzzleEnv(w), 'generator', ['Fuel first, then the spark plug. Open the fuel valve before using the choke.', 'Prime three times, then pull when the needle is in the green zone.']), async () => {
      st.removeItem('fuelCan'); st.removeItem('sparkPlug'); st.setFlag('power_on');
      w.audio.play('generator_start', { position: gen.position });
    }, { requires: () => (!st.has('fuelCan') && !st.has('sparkPlug') ? 'The tank is dry and the spark plug is cracked.' : !st.has('fuelCan') ? 'The tank is dry. You need fuel.' : !st.has('sparkPlug') ? 'The spark plug is cracked. You need a new one.' : null) });
    w.sound('amb_generator', gen.position, { when: power, volume: 0.8 });
    steam(w, V(D.x - 0.6, 2.9, D.z - 1.4), 8).emitRate = power() ? 8 : 0;

    // ---------- Relay station ----------
    const R = LOTS.station;
    const stn = w.buildings.build({ name: 'station', x: R.x, z: R.z, y: 0.3, w: 9, d: 7, h: 3.6, wall: 'concreteWall', interiorWall: 'concreteWall2', floor: 'concreteFloor', roof: 'flat', roofMat: 'metalPlate', foundation: 0.3,
      openings: [{ side: 'w', offset: 0, width: 1.1, height: 2.2, kind: 'door' }, { side: 'n', offset: -2.6, width: 1.1, height: 2.2, kind: 'door' }, { side: 'w', offset: 2.4, width: 1.4, height: 1, sill: 1.1, kind: 'window' }] });
    w.buildings.stairs('station_steps', V(R.x - 5.1, 0, R.z), 0.3, 0.9, 1.6, Math.PI / 2, 'concreteFloor');
    const plaqueYear = '1987';
    sign(w, 'c2_plaque', V(R.x - 4.62, 1.75, R.z - 1.4), -Math.PI / 2, ['HOLLOW PINES RELAY STATION', `CONSTRUCTED ${plaqueYear}`, 'Meridian Utilities'], [1.2, 0.6], '#6d5a2e', '#f2e4b0');
    const sd = stn.doorways.find((d) => d.side === 'w')!; const nd = stn.doorways.find((d) => d.side === 'n')!;
    w.door({ id: 'c2_station', pos: sd.pos, rotY: sd.rotY, metal: true, lockedBy: 'stationKey', lockedDialogue: 'c2_station_locked', tex: 'blueMetal' });
    w.door({ id: 'c2_station_back', pos: nd.pos, rotY: nd.rotY, metal: true, tex: 'blueMetal', lockedUntil: () => st.is('door:c2_station'), lockedText: 'Locked from inside' });
    w.place('officeDesk', V(R.x + 2.6, 0.3, R.z + 2.6), {}); w.place('metalRack', V(R.x + 4, 0.3, R.z - 1.8), { rotY: -Math.PI / 2 }); w.place('pipes', V(R.x - 2, 0.3, R.z - 3.2), { rotY: 0, collider: false });
    const deskRadio = w.place('radio', V(R.x + 2.6, 1.07, R.z + 2.75), { rotY: Math.PI, pickable: true, unique: true, collider: false, scale: 1.3 });
    const { mat: scope, redraw } = w.mats.screen('c2_scope', (ctx, W, Hh) => { ctx.fillStyle = '#02140c'; ctx.fillRect(0, 0, W, Hh); ctx.strokeStyle = '#3cff9a'; ctx.lineWidth = 3; ctx.beginPath(); for (let x = 0; x < W; x++) { const y = Hh / 2 + Math.sin(x * 0.06) * Hh * 0.3 * Math.sin(x * 0.007); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); ctx.fillStyle = '#3cff9a'; ctx.font = '26px monospace'; ctx.fillText('147.300 MHz  UPLINK ARMED', 16, 36); }, 512, 320, 1.2);
    const screenMesh = MeshBuilder.CreatePlane('c2_scopeScreen', { width: 0.9, height: 0.56 }, s); screenMesh.position = V(R.x + 3.4, 1.55, R.z + 3.38); screenMesh.material = scope;
    let ph = 0; w.onUpdate((dt) => { screenMesh.setEnabled(power()); if (!power()) return; ph += dt; if (Math.floor(ph * 8) !== Math.floor((ph - dt) * 8)) redraw((ctx, W, Hh) => { ctx.fillStyle = '#02140c'; ctx.fillRect(0, 0, W, Hh); ctx.strokeStyle = '#3cff9a'; ctx.lineWidth = 3; ctx.beginPath(); for (let x = 0; x < W; x++) { const y = Hh / 2 + Math.sin(x * 0.06 + ph * 6) * Hh * 0.3 * Math.sin(x * 0.007 + ph); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); ctx.fillStyle = '#3cff9a'; ctx.font = '26px monospace'; ctx.fillText('147.300 MHz  UPLINK ARMED', 16, 36); }); });
    w.interactions.registerNode(deskRadio, { id: 'c2_station_radio', prompt: () => (power() ? 'Use the radio desk' : 'Radio desk (no power)'), enabled: () => !st.is('c2_station_radio'),
      onInteract: async () => {
        if (!power()) { w.audio.play('switch'); w.ui.toast('No power', 'The station is dead. The village generator must be running.', 'bolt'); return; }
        w.audio.play('radio_tune'); st.setFlag('c2_station_radio'); await w.game.dialogue.play('c2_station_radio');
      } });
    w.document('c2_printout', 'ev_relay_printout', 'clipboard', V(R.x + 1.9, 1.07, R.z + 2.5), 0.2);
    interiorLight(w, 'station_light', V(R.x, 3.5, R.z), new Color3(0.8, 0.95, 1), 3, 10, power, 0.3);
    w.beacon('station_beacon', V(R.x, 3.95, R.z), new Color3(1, 0.2, 0.05), power);
    w.sound('amb_hum', V(R.x + 2, 1.5, R.z + 2), { when: power, volume: 0.6 });

    // ---------- the hatch ----------
    const hatchY = 0.05;
    const frame = w.buildings.block('hatch_frame', [2, 0.3, 2], V(HATCH.x, hatchY + 0.15, HATCH.z), 'concreteWall', { collide: false });
    frame.isPickable = false;
    const lid = MeshBuilder.CreateBox('hatch_lid', { width: 1.6, height: 0.08, depth: 1.6 }, s); lid.material = w.mats.surface('rustyMetal');
    const hinge = new TransformNode('hatch_hinge', s); hinge.position = V(HATCH.x, hatchY + 0.34, HATCH.z + 0.8); lid.parent = hinge; lid.position = V(0, 0, -0.8);
    w.addCaster(lid);
    const pad = MeshBuilder.CreateBox('hatch_keypad', { width: 0.3, height: 0.4, depth: 0.12 }, s); pad.position = V(HATCH.x + 1.2, 0.6, HATCH.z); pad.material = w.mats.surface('blueMetal');
    const pit = MeshBuilder.CreateBox('hatch_pit', { width: 1.5, height: 0.02, depth: 1.5 }, s); pit.position = V(HATCH.x, hatchY + 0.31, HATCH.z); pit.material = w.mats.plain('pitBlack', new Color3(0, 0, 0), 1, 0);
    if (st.is('c2_hatch_open')) hinge.rotation.x = -1.9;
    const lidCol = w.blocker('hatch_col', V(HATCH.x, 0.5, HATCH.z), [1.8, 1, 1.8]);
    w.puzzleStation('station_hatch', pad, 'Enter the hatch code', () => new KeypadPuzzle(puzzleEnv(w), 'station_hatch', 'Hatch Keypad', 'Four-digit code', plaqueYear, ['Karl Voss wrote that the code is on the building.', 'The station plaque says when it was constructed.'], 'A weatherproof keypad bolted to the hatch frame. Fresh scratches around the keys.'), async () => {
      st.setFlag('c2_hatch_open'); w.audio.play('door_open', { position: hinge.position, rate: 0.6 });
      await tween(hinge, 'rotation.x', -1.9, 1.6, s);
      await w.game.dialogue.play('c2_hatch');
    }, { requires: () => (!st.is('c2_station_radio') ? 'Something about this hatch… better learn more first (relay station).' : null) });
    w.interactions.register({ id: 'c2_descend', meshes: [pit], prompt: 'Descend into the dark', enabled: () => st.is('c2_hatch_open'), onInteract: async () => {
      st.setFlag('c2_descend'); lidCol.dispose(); await w.game.completeChapter(2);
    } });
    w.onUpdate(() => { lidCol.checkCollisions = true; });

    bounds(w, -36, 36, -32, 142);
  },

  spawn(w) { const t = w.terrain!; return { pos: V(0.5, t.height(0.5, -24) + 0.2, -24), yaw: 0 }; },

  async onStart(w, first) {
    if (!first) return;
    const t = w.terrain!; const G = (x: number, z: number, dy = 0) => V(x, t.height(x, z) + dy, z);
    await w.cine.play({ shots: [
      { path: [G(-20, -30, 14), G(-6, 10, 9), G(4, 60, 7)], target: [G(0, 30, 2), G(0, 70, 3), G(12, 122, 3)], duration: 9 },
    ], fadeIn: true, fadeOut: true });
  },

  async radioAction(w) {
    w.audio.play('amb_static', { volume: 0.4 });
    w.ui.toast('Radio', w.state.is('c2_station_radio') ? 'Tomas: "The hatch, Adam. Behind the station."' : 'A carrier hums under the static. It is strongest at the north end of the street.', 'radio');
  },
};
