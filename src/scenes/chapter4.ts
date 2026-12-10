import { Color3, MeshBuilder } from '@babylonjs/core';
import type { ChapterModule } from './types';
import type { World } from '../engine/World';
import { CircuitPuzzle, parseLayout } from '../puzzles/CircuitPuzzle';
import { KeypadPuzzle } from '../puzzles/KeypadPuzzle';
import { TerminalPuzzle } from '../puzzles/TerminalPuzzle';
import { COMMS } from '../puzzles/layouts';
import { V, corridor, facilityLight, puzzleEnv, room, sign, steam } from './common';

/**
 * Chapter 4 — The Truth. Project Echo laboratories (Level 4): two labs, the server room terminal,
 * the observation cell holding Dr. Lena Moreau, communications rack, the Sleep Ward, the Director's
 * office and the control center with the Phase Key and service lift.
 *
 * Main hall runs along z (x = 0) from the lift lobby (z 0) to the control center (z 64).
 */
export const chapter4: ChapterModule = {
  n: 4,
  music: 'music_lab',
  ambience: ['amb_hum', 'amb_machinery', 'amb_alarm'],
  grade: 'lab',
  outdoor: false,
  fog: 0.022,
  tip: 'Some decisions cannot be undone. Your choices here decide which endings are possible.',
  models: ['fluorescent', 'pipes', 'officeDesk', 'metalStool', 'drawerCabinet', 'steelShelves', 'metalRack', 'powerBox', 'securityCamera', 'microscope', 'chemistrySet', 'laptop',
    'television', 'consolePanel', 'multimeter', 'circuitBoard', 'clipboard', 'binder', 'notepads', 'medkit', 'crate', 'bedFrame', 'cassette', 'bookshelf', 'woodenChair', 'gasMask'],

  async build(w) {
    const s = w.scene; const st = w.state; const on = () => true;
    w.atmo.setup({ hdri: 'nightAlt', envIntensity: 0.4, fogDensity: 0.02, fogColor: new Color3(0.03, 0.035, 0.04), moonIntensity: 0, ambient: 0.14, skybox: false });
    s.clearColor.set(0, 0, 0, 1);

    // ---------- main hall ----------
    corridor(w, 'hall', 'z', 0, 0, 64, { width: 4, height: 3.4, wall: 'whitePlaster', floor: 'concreteFloor',
      gaps: [{ side: -1, at: 10, width: 8 }, { side: 1, at: 10, width: 8 }, { side: -1, at: 24, width: 6 }, { side: 1, at: 26, width: 10 }, { side: -1, at: 40, width: 8 }, { side: 1, at: 44, width: 8 }] });
    for (let z = 4; z < 64; z += 8) facilityLight(w, `h${z}`, V(0, 3.4, z), on, 10);
    sign(w, 'c4_sign', V(1.9, 2.4, 2), -Math.PI / 2, ['LEVEL 4 — RESEARCH', 'Lab A · Lab B · Servers · Observation', 'Sleep Ward B · Director · Control'], [1.8, 0.8], '#0f1720', '#cfe0ee');
    w.trigger({ id: 'c4_enter', pos: V(0, 0, 3), radius: 2.5, onEnter: () => w.game.dialogue.play('c4_enter') });
    w.sound('amb_alarm', V(0, 3, 60), { volume: 0.25 });

    // ---------- Lab A (west, z10) ----------
    room(w, 'labA', -2.2 - 4, 10, 8, 8, 3.2, [{ side: 'e', offset: 0, width: 1.6, height: 2.3, kind: 'door' }], { wall: 'whitePlaster' });
    w.buildings.block('labA_bench', [5, 0.9, 1], V(-6.2, 0.45, 12.9), 'metalPlate', { surface: 'metal' });
    w.place('microscope', V(-7.4, 0.9, 12.9), { rotY: Math.PI, collider: false }); w.place('chemistrySet', V(-5.6, 0.9, 12.9), { rotY: Math.PI, collider: false });
    w.place('steelShelves', V(-9.6, 0, 8), { rotY: Math.PI / 2 }); w.place('metalStool', V(-6.4, 0, 12));
    facilityLight(w, 'labA_l', V(-6.2, 3.2, 10), on, 9);
    w.trigger({ id: 'c4_lab_1', pos: V(-6.2, 0, 10), radius: 2.8, onEnter: () => st.setFlag('c4_lab_1') });
    w.pickup({ id: 'c4_labA_med', item: 'medkit', model: 'medkit', pos: V(-9.6, 1.05, 8), scale: 0.7 });

    // ---------- Lab B (east, z10) ----------
    room(w, 'labB', 2.2 + 4, 10, 8, 8, 3.2, [{ side: 'w', offset: 0, width: 1.6, height: 2.3, kind: 'door' }], { wall: 'whitePlaster' });
    w.place('bedFrame', V(6.2, 0, 11.5), { rotY: 0 }); w.place('consolePanel', V(9.6, 0, 9), { rotY: -Math.PI / 2 });
    w.place('television', V(9.5, 1.2, 12), { rotY: -Math.PI / 2, collider: false });
    w.document('c4_wardrec', 'ev_ward_records', 'binder', V(4, 0.95, 7), 0.4);
    w.buildings.block('labB_desk', [1.8, 0.9, 0.8], V(4, 0.45, 7), 'metalPlate', { surface: 'metal' });
    facilityLight(w, 'labB_l', V(6.2, 3.2, 10), on, 9);
    w.trigger({ id: 'c4_lab_2', pos: V(6.2, 0, 10), radius: 2.8, onEnter: () => st.setFlag('c4_lab_2') });

    // ---------- Server room (west, z24) ----------
    room(w, 'servers', -2.2 - 3.5, 24, 7, 6, 3, [{ side: 'e', offset: 0, width: 1.3, height: 2.3, kind: 'door' }], { wall: 'concreteWall2' });
    for (let i = 0; i < 3; i++) { const rack = w.buildings.block(`rack${i}`, [0.8, 2.2, 1], V(-8.4 + i * 1.3, 1.1, 26.2), 'blueMetal', { surface: 'metal' }); rack.receiveShadows = true; }
    const blink = w.mats.plain('rackLeds', new Color3(0.2, 1, 0.4), 0.4, 0, { emissive: new Color3(0.4, 2.5, 0.8) });
    for (let i = 0; i < 12; i++) { const l = MeshBuilder.CreatePlane('led', { size: 0.03 }, s); l.position = V(-8.6 + (i % 3) * 1.3 + Math.random() * 0.3, 0.6 + Math.random() * 1.5, 25.69); l.rotation.y = Math.PI; l.material = blink; }
    w.place('officeDesk', V(-5, 0, 21.6), { rotY: Math.PI }); w.place('metalStool', V(-5, 0, 22.4));
    const term = w.place('laptop', V(-5, 0.78, 21.5), { rotY: 0, collider: false, pickable: true, unique: true });
    w.lamp('servers_l', V(-5.7, 2.9, 24), new Color3(0.6, 0.8, 1), 2, 8);
    w.sound('amb_hum', V(-7, 1.5, 26), { volume: 0.8 });
    w.puzzleStation('server_terminal', term, 'Use the server terminal', () => new TerminalPuzzle(puzzleEnv(w), 'server_terminal', 'ECHO-SRV-01', 'Director workstation', {
      host: 'echo-srv-01', user: 'a.halvorsen', password: 'talvi', goalFile: 'purpose.txt',
      motd: 'MERIDIAN RESEARCH NETWORK — PROJECT ECHO\nUnauthorised access is a criminal offence.\nType help for commands.',
      files: [
        { name: 'README', content: 'Note to self (A.H.): password = the name the Met Office gave the storm we are waiting for. See weather.log.' },
        { name: 'weather.log', content: 'OCT 18 — Severe storm warning issued for the ridge. Designation: TALVI.\nForecast: lightning, 110 km/h gusts. Uplink window: storm peak.' },
        { name: 'purpose.txt', locked: true, content: 'ECHO carrier entrains the listener\'s brainwaves and implants an "authority voice". Phase II: nationwide broadcast through the telecom backbone. Buyer: undisclosed. Delivery: the night of the storm.', onRead: () => w.game.collectEvidence('ev_purpose') },
        { name: 'manifest.txt', locked: true, content: 'Trial data backup scheduled to mirror to the tower transmitter cache at 02:00. Command: preserve at the rack console.', onRead: () => w.game.collectEvidence('ev_server_manifest') },
      ],
    }, ['The README tells you where to look.', 'The password is the storm designation in weather.log: talvi. Then: login talvi, cat purpose.txt']), () => undefined);
    // preserve data (optional, enables Truth ending)
    const rackConsole = MeshBuilder.CreateBox('rack_console', { width: 0.5, height: 0.35, depth: 0.08 }, s); rackConsole.position = V(-7.1, 1.3, 25.68); rackConsole.material = w.mats.plain('consoleScreen', new Color3(0.1, 0.3, 0.2), 0.3, 0, { emissive: new Color3(0.1, 0.6, 0.3) });
    w.interactions.register({ id: 'c4_preserve', meshes: [rackConsole], prompt: () => (st.is('data_preserved') ? 'Backup mirrored' : 'Mirror trial data to the tower cache'), enabled: () => !st.is('data_preserved'),
      onInteract: async () => {
        if (!st.is('puzzle:server_terminal')) { w.ui.toast('Access denied', 'Log in at the server terminal first.', 'lock'); return; }
        w.audio.play('computer'); st.setFlag('data_preserved'); w.game.collectEvidence('ev_server_manifest');
        w.ui.toast('Data preserved', 'Trial data mirrored to the tower cache. It will survive if the tower stands.', 'check');
      } });

    // ---------- Observation (east, z26): Lena behind glass ----------
    room(w, 'obsOuter', 2.2 + 5, 26, 10, 10, 3.2, [{ side: 'w', offset: 0, width: 1.4, height: 2.3, kind: 'door' }], { wall: 'whitePlaster' });
    // inner cell, separated by a glass wall at x = 8.5
    const glass = MeshBuilder.CreatePlane('obs_glass', { width: 9.6, height: 3 }, s); glass.position = V(8.5, 1.5, 26); glass.rotation.y = Math.PI / 2;
    glass.material = w.mats.plain('frosted', new Color3(0.55, 0.62, 0.66), 0.25, 0, { alpha: 0.32 });
    w.blocker('obs_glass_col', V(8.5, 1.5, 26), [0.1, 3, 9.6]);
    // Lena: a silhouette behind frosted glass (placeholder for a licensed animated character model)
    const lena = MeshBuilder.CreateCapsule('lena', { height: 1.68, radius: 0.22 }, s); lena.position = V(10.2, 0.84, 26.5);
    lena.material = w.mats.plain('lenaSil', new Color3(0.08, 0.08, 0.09), 0.8, 0);
    const head = MeshBuilder.CreateSphere('lenaHead', { diameter: 0.26 }, s); head.parent = lena; head.position.y = 0.92; head.material = lena.material;
    w.lamp('obs_cell', V(11, 3, 26), new Color3(0.85, 0.9, 1), 2.6, 7);
    let sway = 0; w.onUpdate((dt) => { sway += dt; lena.position.y = 0.84 + Math.sin(sway * 1.3) * 0.01; lena.rotation.y = Math.sin(sway * 0.4) * 0.3 - Math.PI / 2; if (st.is('lena_trusted') && st.is('c4_lena_out')) lena.setEnabled(false); });
    let knock = 0; w.onUpdate((dt) => { if (st.is('c4_comms')) return; knock -= dt; if (knock <= 0) { knock = 4 + Math.random() * 3; w.audio.play('door_locked', { position: V(8.5, 1.5, 26), volume: 0.7 }); } });
    w.trigger({ id: 'c4_lena_found', pos: V(6.5, 0, 26), radius: 2.4, onEnter: async () => { st.setFlag('c4_lena_found'); await w.game.dialogue.play('c4_lena_found'); } });
    facilityLight(w, 'obs_l', V(5, 3.2, 26), on, 8);
    // comms rack
    const comms = w.place('powerBox', V(3, 1.2, 30.7), { rotY: Math.PI, pickable: true, unique: true, collider: false, scale: 1.3 });
    w.puzzleStation('comms_wiring', comms, 'Rewire the communications rack', () => new CircuitPuzzle(puzzleEnv(w), 'comms_wiring', 'Comms Rack', 'Intercom & uplink routing', parseLayout(COMMS.rows), ['Route the feed to both the intercom and the speaker relay.', 'The T-junction under the corner must face left and down.'], 'Rotate the junctions so the intercom and speaker relays both receive the feed.'), async () => {
      st.setFlag('c4_comms'); w.audio.play('switch');
    }, { requires: () => (!st.is('c4_lena_found') ? 'Something is knocking further in. Investigate first.' : null) });
    const intercom = MeshBuilder.CreateBox('obs_intercom', { width: 0.3, height: 0.42, depth: 0.08 }, s); intercom.position = V(8.42, 1.45, 22.5); intercom.rotation.y = -Math.PI / 2; intercom.material = w.mats.surface('metalPlate');
    w.interactions.register({ id: 'c4_intercom', meshes: [intercom], prompt: 'Talk to Dr. Moreau', enabled: () => st.is('c4_comms') && !st.is('c4_trust_decided'),
      onInteract: async () => {
        await w.game.dialogue.play('c4_lena_talk');
        if (st.is('lena_trusted')) { st.addItem('overrideCode'); w.ui.toast('Item', 'Ward override code (0417)', 'note'); w.game.collectEvidence('ev_lena_testimony'); st.setFlag('c4_lena_out'); }
      } });

    // ---------- Sleep Ward B (west, z40) ----------
    room(w, 'ward', -2.2 - 6, 40, 12, 8, 3.2, [{ side: 'e', offset: 0, width: 2, height: 2.4, kind: 'door' }], { wall: 'whitePlaster' });
    const bodyMat = w.mats.plain('sheet', new Color3(0.7, 0.72, 0.74), 0.8, 0);
    for (let i = 0; i < 4; i++) for (const zz of [37.4, 42.6]) {
      const x = -4.4 - i * 2.4; w.place('bedFrame', V(x, 0, zz), { rotY: 0, scale: 0.9 });
      const sleeper = MeshBuilder.CreateCapsule('sleeper', { height: 1.6, radius: 0.18 }, s); sleeper.rotation.x = Math.PI / 2; sleeper.position = V(x, 0.72, zz); sleeper.material = bodyMat; sleeper.isPickable = false;
    }
    w.sound('amb_hum', V(-8, 1.5, 40), { volume: 0.9 });
    facilityLight(w, 'ward_l1', V(-5.5, 3.2, 40), on, 9); facilityLight(w, 'ward_l2', V(-10.5, 3.2, 40), on, 9);
    w.trigger({ id: 'c4_ward_seen', pos: V(-5, 0, 40), radius: 2.5, onEnter: async () => { st.setFlag('c4_ward_seen'); await w.game.dialogue.play('c4_ward'); } });
    const wardConsole = w.place('consolePanel', V(-13.6, 0, 40), { rotY: Math.PI / 2, pickable: true, unique: true });
    w.puzzleStation('ward_release', wardConsole, 'Ward release console', () => new KeypadPuzzle(puzzleEnv(w), 'ward_release', 'Ward B Release', 'Override authorisation', '0417', ['Dr. Moreau knows the override. If you didn\'t trust her, the Director keeps a written copy.', 'The override is 0417.'], 'RELEASE SEQUENCE: enter the four-digit director override. Sedation will taper over forty minutes.'), async () => {
      st.setFlag('ward_released'); await w.game.dialogue.play('c4_ward_released');
    }, { requires: () => (!st.has('overrideCode') && !st.is('ward_released') ? 'You need the override code first.' : null) });

    // ---------- Director's office (east, z44) ----------
    room(w, 'director', 2.2 + 4, 44, 8, 8, 3, [{ side: 'w', offset: 0, width: 1.2, height: 2.2, kind: 'door' }], { wall: 'cabinetWood', inner: 'plaster', floor: 'floorPlanks', surface: 'wood' });
    w.door({ id: 'c4_director', pos: V(2.2, 0, 44), rotY: -Math.PI / 2, tex: 'cabinetWood', lockedUntil: () => st.is('c4_trust_decided'), lockedText: 'Locked — security release pending' });
    w.place('officeDesk', V(7, 0, 45.5), { rotY: -Math.PI / 2 }); w.place('woodenChair', V(7.8, 0, 45.5), { rotY: -Math.PI / 2 }); w.place('bookshelf', V(9.8, 0, 42), { rotY: -Math.PI / 2 });
    w.document('c4_hlog', 'ev_halvorsen_log', 'cassette', V(6.9, 0.78, 45.9), 0, () => { if (!st.is('c4_hlog_heard')) { st.setFlag('c4_hlog_heard'); void w.game.dialogue.play('c4_halvorsen'); } });
    const desk = w.place('notepads', V(6.8, 0.79, 45.0), { collider: false, pickable: true, unique: true, rotY: 0.3 });
    w.interactions.registerNode(desk, { id: 'c4_override_note', prompt: 'Search the desk drawer', enabled: () => st.is('c4_trust_decided') && !st.has('overrideCode') && !st.is('ward_released'),
      onInteract: () => { st.addItem('overrideCode'); w.audio.play('paper'); w.ui.toast('Item', 'Ward override code (0417)', 'note'); } });
    w.lamp('director_l', V(6.2, 2.9, 44), new Color3(1, 0.8, 0.6), 2.2, 8, { flicker: 0.1 });

    // ---------- Control center (north end) ----------
    room(w, 'control', 0, 70, 14, 12, 4, [{ side: 's', offset: 0, width: 4, height: 3.2, kind: 'door' }, { side: 'n', offset: 4, width: 2, height: 2.6, kind: 'door' }], { wall: 'concreteWall2' });
    for (let i = 0; i < 4; i++) w.place('consolePanel', V(-4.5 + i * 3, 0, 74), { rotY: Math.PI });
    const big = w.mats.screen('c4_wall', (ctx, W, Hh) => { ctx.fillStyle = '#05080c'; ctx.fillRect(0, 0, W, Hh); ctx.fillStyle = '#ff4630'; ctx.font = 'bold 40px monospace'; ctx.fillText('UPLINK WINDOW: T-00:52:00', 30, 70); ctx.fillStyle = '#7cc4ff'; ctx.font = '28px monospace'; ctx.fillText('CARRIER 147.300 MHz  ◉ TOWER RIDGE-1', 30, 130); ctx.fillText('WARD B SUBJECTS: 41  STATUS: STASIS', 30, 180); }, 1024, 320, 1.3);
    const wall = MeshBuilder.CreatePlane('c4_wallscreen', { width: 6, height: 1.9 }, s); wall.position = V(-1, 2.5, 75.85); wall.material = big.mat;
    w.buildings.block('phase_pedestal', [0.6, 1, 0.6], V(0, 0.5, 69), 'metalPlate', { surface: 'metal' });
    w.pickup({ id: 'c4_phasekey', item: 'phaseKey', model: 'circuitBoard', pos: V(0, 1.02, 69), scale: 1.2, prompt: 'Take the Phase Key', onPick: () => void w.game.dialogue.play('c4_phase_key') });
    w.lamp('control_l', V(0, 3.9, 68), new Color3(0.8, 0.9, 1), 4.5, 13);
    w.lamp('control_l2', V(0, 3.9, 73.5), new Color3(0.8, 0.9, 1), 3.5, 11);
    w.beacon('control_beacon', V(-6.5, 3.6, 75.5));
    // service lift
    corridor(w, 'lift', 'z', 4, 76, 80, { width: 2.2, height: 2.6 });
    steam(w, V(4, 0.2, 79), 6);
    w.trigger({ id: 'c4_exit', pos: V(4, 0, 78.5), radius: 1.2, when: () => st.has('phaseKey'), onEnter: async () => { st.setFlag('c4_exit'); await w.game.completeChapter(4); } });
    w.blocker('lift_gate', V(4, 1.3, 76.3), [2.2, 2.6, 0.1]).checkCollisions = !st.has('phaseKey');
    w.onUpdate(() => { const g = s.getMeshByName('lift_gate'); if (g) g.checkCollisions = !st.has('phaseKey'); });
  },

  spawn() { return { pos: V(0, 0.1, 1.2), yaw: 0 }; },

  async radioAction(w: World) {
    w.audio.play('amb_static', { volume: 0.4 });
    w.ui.toast('Radio', 'The carrier is deafening down here. The radio is useless.', 'radio');
  },
};
