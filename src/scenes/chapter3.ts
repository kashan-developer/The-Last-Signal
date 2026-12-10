import { Color3, MeshBuilder } from '@babylonjs/core';
import type { ChapterModule } from './types';
import type { World } from '../engine/World';
import { CircuitPuzzle, parseLayout } from '../puzzles/CircuitPuzzle';
import { BREAKER } from '../puzzles/layouts';
import { KeypadPuzzle } from '../puzzles/KeypadPuzzle';
import { V, corridor, facilityLight, puzzleEnv, room, sign, sparks, steam } from './common';

/**
 * Chapter 3 — Below the Surface. The Project Echo service level: access tunnel, maintenance office,
 * generator hall (breaker routing), security checkpoint, records room, storage, the bunker with the
 * intercom and pump-room seal, the dormitory and the laboratory door.
 *
 * Plan (x east, z north; corridor walls at x = ±1.7):
 *   Tunnel A  z 0..46   — office (W, z14), generator hall (E, z26), guard booth (W, z40), checkpoint door z46
 *   Tunnel B  z 46..88  — records (E, z58), storage (W, z70), live cables z78
 *   Bunker    z 88..100 — dormitory (W), pump room seal (E), lab door (N)
 */
const powered = (w: World) => w.state.is('c3_power');

export const chapter3: ChapterModule = {
  n: 3,
  music: 'music_underground',
  ambience: ['amb_drip', 'amb_machinery', 'amb_hum'],
  grade: 'underground',
  outdoor: false,
  fog: 0.035,
  tip: 'Sparking cables are lethal. Watch for the blue flashes and pass on the far side of the corridor.',
  models: ['fluorescent', 'cagedLight', 'wallLamp', 'pipes', 'officeDesk', 'metalStool', 'drawerCabinet', 'steelShelves', 'metalRack', 'powerBox', 'securityCamera', 'cassette',
    'clipboard', 'binder', 'notepads', 'medkit', 'toolbox', 'crate', 'militaryCrate', 'barrel', 'gasMask', 'bedFrame', 'laptop', 'television', 'consolePanel', 'jerrycan', 'shutterDoor'],

  async build(w) {
    const s = w.scene; const st = w.state; const pw = () => powered(w);
    w.atmo.setup({ hdri: 'nightAlt', envIntensity: 0.12, fogDensity: 0.035, fogColor: new Color3(0.02, 0.022, 0.025), moonIntensity: 0, ambient: 0.05, skybox: false });
    s.clearColor.set(0, 0, 0, 1);

    // ---------- entry stairs (from the hatch) ----------
    corridor(w, 'stairwell', 'z', 0, -10, 0, { height: 6, gaps: [] });
    w.buildings.stairs('entry_stairs', V(0, 0, -9.5), 3.5, 6, 2.6, Math.PI, 'concreteFloor');
    w.blocker('stair_top', V(0, 3, -10.2), [3.4, 6, 0.4]);

    // ---------- Tunnel A ----------
    corridor(w, 'tunnelA', 'z', 0, 0, 46, { gaps: [{ side: -1, at: 14, width: 6 }, { side: 1, at: 26, width: 10 }, { side: -1, at: 40, width: 5 }] });
    for (const z of [4, 12, 20, 28, 36, 44]) facilityLight(w, `lA${z}`, V(0, 3, z), pw);
    w.place('pipes', V(1.45, 0, 8), { rotY: -Math.PI / 2, collider: false }); w.place('pipes', V(1.45, 0, 34), { rotY: -Math.PI / 2, collider: false });
    sign(w, 'c3_sign_a', V(-1.58, 2.2, 5), Math.PI / 2, ['MERIDIAN — PROJECT ECHO', 'SERVICE LEVEL 1', 'Authorised personnel only'], [1.6, 0.7], '#1a1f24', '#c8d4dc');
    w.trigger({ id: 'c3_entered', pos: V(0, 0, 3), radius: 2.5, onEnter: async () => { st.setFlag('c3_entered'); await w.game.dialogue.play('c3_enter'); } });
    w.sound('amb_drip', V(-1, 2.5, 18), { volume: 0.6 });

    // maintenance office (west, z14)
    room(w, 'office', -1.7 - 3.5, 14, 7, 6, 2.8, [{ side: 'e', offset: 0, width: 1.2, height: 2.2, kind: 'door' }], { inner: 'plaster' });
    w.door({ id: 'c3_office', pos: V(-1.7, 0, 14), rotY: Math.PI / 2, metal: true, tex: 'blueMetal', startOpen: false });
    w.place('officeDesk', V(-6.5, 0, 15.8), { rotY: 0 }); w.place('metalStool', V(-6.5, 0, 14.9));
    w.place('steelShelves', V(-8.3, 0, 12.5), { rotY: Math.PI / 2 }); w.place('drawerCabinet', V(-4, 0, 11.4), { rotY: Math.PI });
    const cardNode = w.place('clipboard', V(-6.2, 0.78, 15.9), { collider: false, pickable: true, unique: true, scale: 0.8 });
    w.pickup({ id: 'c3_card', item: 'securityCard', mesh: cardNode, pos: cardNode.position, prompt: 'Take the security card' });
    w.pickup({ id: 'c3_office_bat', item: 'battery', model: 'toolbox', pos: V(-8.3, 1.1, 12.5), scale: 0.6, prompt: 'Search the toolbox' });
    w.pickup({ id: 'c3_gasmask', item: 'gasMask', model: 'gasMask', pos: V(-4, 0.95, 11.4), scale: 1 });
    w.lamp('office_lamp', V(-5.2, 2.75, 14), new Color3(1, 0.8, 0.6), 2, 7, { flicker: 0.6 });

    // generator hall (east, z26)
    room(w, 'genhall', 1.7 + 6, 26, 12, 10, 5, [{ side: 'w', offset: 0, width: 1.6, height: 2.4, kind: 'door' }], { wall: 'concreteWall2' });
    w.door({ id: 'c3_genhall', pos: V(1.7, 0, 26), rotY: -Math.PI / 2, metal: true, slide: true, width: 1.5, lockedBy: 'securityCard', lockedText: 'Card reader — access denied', tex: 'metalPlate' });
    w.place('pipes', V(11, 0, 22), { rotY: Math.PI, collider: false, scale: 1.4 });
    w.place('powerBox', V(13.5, 1, 26), { rotY: -Math.PI / 2, collider: false, scale: 1.4 });
    w.place('metalRack', V(9, 0, 30.4), {}); w.place('barrel', V(4, 0, 30)); w.place('barrel', V(4.8, 0, 30.4));
    const gens = [V(6, 0, 23), V(9.5, 0, 23)].map((p, i) => { const b = w.buildings.block(`turbine${i}`, [2.4, 2, 1.6], p.add(V(0, 1, 0)), 'rustyMetal', { surface: 'metal' }); return b; });
    gens.forEach((g) => w.addCaster(g));
    w.sound('amb_generator', V(8, 1, 23), { when: pw, volume: 0.9 });
    steam(w, V(11.5, 0.3, 22.4), 12);
    const breaker = MeshBuilder.CreateBox('breaker', { width: 1.4, height: 1.6, depth: 0.25 }, s); breaker.position = V(13.55, 1.5, 28.5); breaker.material = w.mats.surface('metalPlate', { tint: new Color3(0.5, 0.6, 0.5) });
    w.lamp('genhall_em', V(8, 4.9, 26), new Color3(1, 0.15, 0.08), 2.4, 12, { when: () => !pw() });
    w.lamp('genhall_on', V(8, 4.9, 26), new Color3(0.85, 0.92, 1), 4, 14, { when: pw });
    w.puzzleStation('breaker_circuit', breaker, 'Reroute the breaker panel', () => new CircuitPuzzle(puzzleEnv(w), 'breaker_circuit', 'Breaker Panel', 'Emergency power routing', parseLayout(BREAKER.rows), ['Start at the source on the left and follow the lit cable.', 'Each relay (ringed) must be powered. T-junctions can feed two directions at once.']), async () => {
      st.setFlag('c3_power'); w.audio.play('generator_start', { position: V(8, 1, 23) }); w.audio.play('switch');
    });

    // guard booth (west, z40)
    room(w, 'booth', -1.7 - 2.5, 40, 5, 5, 2.7, [{ side: 'e', offset: 0, width: 1, height: 2.1, kind: 'door' }, { side: 'e', offset: 1.6, width: 1.2, height: 0.8, sill: 1, kind: 'window' }]);
    w.place('officeDesk', V(-4.6, 0, 41.6)); w.place('television', V(-4.3, 0.78, 41.9), { rotY: Math.PI, collider: false, scale: 0.7 });
    w.document('c3_roster', 'ev_shift_roster', 'clipboard', V(-5, 0.79, 41.4), 0.4);
    w.place('securityCamera', V(-1.4, 2.8, 44.6), { rotY: Math.PI * 0.8, collider: false });
    w.lamp('booth_lamp', V(-4.2, 2.6, 40), new Color3(0.9, 0.95, 1), 1.6, 6, { when: pw });

    // checkpoint door + keypad
    const cp = w.door({ id: 'c3_checkpoint', pos: V(0, 0, 46), rotY: 0, width: 3.2, height: 3, metal: true, slide: true, tex: 'metalPlate', lockedUntil: () => st.is('c3_checkpoint'), lockedText: 'Security checkpoint — sealed' });
    const keypad = MeshBuilder.CreateBox('cp_keypad', { width: 0.25, height: 0.35, depth: 0.08 }, s); keypad.position = V(1.55, 1.4, 45.5); keypad.rotation.y = -Math.PI / 2; keypad.material = w.mats.surface('blueMetal');
    w.puzzleStation('checkpoint_keypad', keypad, 'Use the checkpoint keypad', () => new KeypadPuzzle(puzzleEnv(w), 'checkpoint_keypad', 'Checkpoint Keypad', 'Security level 2', '5830', ['Security changes the code weekly. The guard booth has the roster.', 'The roster lists this week\'s code: 5830.'], 'A heavy keypad with a scratched brass plate: "CODES ROTATE WEEKLY".'), async () => {
      st.setFlag('c3_checkpoint'); await cp.open();
    }, { requires: () => (!pw() ? 'The keypad is dark. No power.' : null) });

    // ---------- Tunnel B ----------
    corridor(w, 'tunnelB', 'z', 0, 46, 88, { gaps: [{ side: 1, at: 58, width: 8 }, { side: -1, at: 70, width: 6 }] });
    for (const z of [50, 62, 74, 84]) facilityLight(w, `lB${z}`, V(0, 3, z), pw);
    sparks(w, V(-1.4, 0.8, 78), () => pw());
    w.place('pipes', V(-1.45, 0, 78), { rotY: Math.PI / 2, collider: false });
    sign(w, 'c3_danger', V(1.58, 1.8, 76), -Math.PI / 2, ['DANGER', 'LIVE CABLES', 'KEEP RIGHT'], [0.9, 0.7], '#e0b000', '#111');

    // records room (east, z58)
    room(w, 'records', 1.7 + 5, 58, 10, 8, 2.9, [{ side: 'w', offset: 0, width: 1.2, height: 2.2, kind: 'door' }], { inner: 'plaster' });
    for (let i = 0; i < 4; i++) w.place('steelShelves', V(4 + i * 2.2, 0, 61.4), {});
    w.place('officeDesk', V(10.5, 0, 56), { rotY: -Math.PI / 2 });
    w.document('c3_memo', 'ev_echo_memo', 'binder', V(10.4, 0.79, 56.2), 1);
    const deck = w.place('cassette', V(10.6, 0.79, 55.3), { rotY: -Math.PI / 2, collider: false, pickable: true, unique: true });
    w.interactions.registerNode(deck, { id: 'c3_deck', prompt: () => (st.has('cassette') ? 'Play the experiment tape' : 'Tape deck (empty)'), enabled: () => !w.state.run.evidence.includes('ev_trial_tape'),
      onInteract: async () => {
        if (!st.has('cassette')) { w.ui.toast('Tape deck', 'Needs a cassette.', 'tape'); return; }
        w.audio.play('switch'); w.audio.play('amb_static', { volume: 0.4 });
        w.game.collectEvidence('ev_trial_tape'); await w.game.screens.readDocument('ev_trial_tape');
      } });
    facilityLight(w, 'records_l', V(6.7, 2.9, 58), pw, 9);

    // storage (west, z70)
    room(w, 'storage', -1.7 - 3, 70, 6, 6, 2.8, [{ side: 'e', offset: 0, width: 1.2, height: 2.2, kind: 'door' }]);
    w.place('militaryCrate', V(-6, 0, 72), { rotY: 0.2 }); w.place('crate', V(-3.8, 0, 72.2)); w.place('crate', V(-3.8, 0.8, 72.2), { rotY: 0.5 }); w.place('metalRack', V(-7.3, 0, 68.5), { rotY: Math.PI / 2 });
    w.pickup({ id: 'c3_cassette', item: 'cassette', model: 'cassette', pos: V(-6, 0.62, 72), rotY: 0.4 });
    w.pickup({ id: 'c3_store_med', item: 'medkit', model: 'medkit', pos: V(-7.3, 1.05, 68.5), scale: 0.7 });
    w.pickup({ id: 'c3_store_bat', item: 'battery', model: 'clipboard', pos: V(-3.8, 1.62, 72.2), prompt: 'Take batteries', count: 2, extra: true });
    w.lamp('storage_l', V(-4.7, 2.7, 70), new Color3(1, 0.3, 0.15), 1.4, 6, { flicker: 0.4 });

    // ---------- Bunker ----------
    room(w, 'bunker', 0, 94, 14, 12, 3.6, [{ side: 's', offset: 0, width: 3.2, height: 3, kind: 'door' }, { side: 'w', offset: 0, width: 1.4, height: 2.2, kind: 'door' }, { side: 'e', offset: 0, width: 1.4, height: 2.2, kind: 'door' }, { side: 'n', offset: 0, width: 1.8, height: 2.4, kind: 'door' }], { wall: 'concreteWall2' });
    facilityLight(w, 'bunker_l1', V(-3, 3.6, 94), pw, 12); facilityLight(w, 'bunker_l2', V(3, 3.6, 94), pw, 12);
    w.place('officeDesk', V(-4, 0, 98.5)); w.place('consolePanel', V(4, 0, 98.6), { rotY: Math.PI });
    w.place('barrel', V(5.8, 0, 89.5)); w.place('militaryCrate', V(-5.5, 0, 89.6));
    // intercom
    const intercom = MeshBuilder.CreateBox('intercom', { width: 0.35, height: 0.5, depth: 0.1 }, s); intercom.position = V(6.85, 1.5, 96.5); intercom.rotation.y = -Math.PI / 2; intercom.material = w.mats.surface('metalPlate');
    const led = MeshBuilder.CreateSphere('intercom_led', { diameter: 0.06 }, s); led.position = V(6.78, 1.72, 96.5);
    led.material = w.mats.plain('ledGreen', new Color3(0.1, 1, 0.3), 0.3, 0, { emissive: new Color3(0.2, 3, 0.6) });
    w.onUpdate(() => led.setEnabled(st.is('c3_tomas_contact') || Math.sin(performance.now() / 180) > 0));
    w.interactions.register({ id: 'c3_intercom', meshes: [intercom], prompt: 'Answer the intercom', enabled: () => pw() && !st.is('c3_tomas_contact'),
      onInteract: async () => { st.setFlag('c3_tomas_contact'); w.audio.play('switch'); w.game.collectEvidence('ev_survivor_tomas'); await w.game.dialogue.play('c3_tomas'); } });
    // pump room seal (east door of the bunker)
    w.door({ id: 'c3_pump', pos: V(7, 0, 94), rotY: -Math.PI / 2, metal: true, width: 1.3, tex: 'rustyMetal', lockedUntil: () => st.is('tomas_freed'), lockedText: 'Pump room — pressure seal' });
    const valve = MeshBuilder.CreateTorus('seal_valve', { diameter: 0.5, thickness: 0.06, tessellation: 24 }, s); valve.position = V(6.85, 1.3, 92.6); valve.rotation.z = Math.PI / 2; valve.material = w.mats.plain('valveRed', new Color3(0.55, 0.05, 0.03), 0.4, 0.6);
    w.interactions.register({ id: 'c3_valve', meshes: [valve], prompt: () => (st.is('c3_tomas_contact') ? 'Release the pump room seal' : 'Pressure valve'), enabled: () => !st.is('tomas_freed'),
      onInteract: async () => {
        if (!st.is('c3_tomas_contact')) { w.ui.toast('Valve', 'Someone may be behind this seal. Find a way to talk to them first.', 'hint'); return; }
        st.setFlag('tomas_freed'); w.audio.play('door_open', { rate: 0.5 }); steam(w, V(6.6, 1.8, 94), 40);
        await w.game.dialogue.play('c3_tomas_freed');
      } });
    w.sound('amb_drip', V(8, 1, 94), { volume: 0.7 });

    // dormitory (west of the bunker)
    room(w, 'dorm', -7 - 4, 94, 8, 10, 2.8, [{ side: 'e', offset: 0, width: 1.4, height: 2.2, kind: 'door' }], { inner: 'plaster' });
    for (let i = 0; i < 3; i++) { w.place('bedFrame', V(-13.6, 0, 90.5 + i * 3), { rotY: Math.PI / 2 }); }
    for (let i = 0; i < 4; i++) w.place('drawerCabinet', V(-8.6, 0, 89.8 + i * 1.1), { rotY: -Math.PI / 2 });
    const locker = w.place('drawerCabinet', V(-14.4, 0, 98.3), { rotY: Math.PI / 2, pickable: true, unique: true });
    w.pickup({ id: 'c3_labcard', item: 'labCard', mesh: locker, pos: locker.position, prompt: 'Search Dr. Moreau\'s locker' });
    w.lamp('dorm_l', V(-11, 2.7, 94), new Color3(1, 0.7, 0.5), 1.6, 8, { flicker: 0.3, when: pw });
    w.lamp('dorm_em', V(-11, 2.7, 94), new Color3(1, 0.12, 0.06), 1, 7, { when: () => !pw() });

    // lab door (north)
    w.door({ id: 'c3_lab', pos: V(0, 0, 100), rotY: 0, metal: true, slide: true, width: 1.8, height: 2.4, lockedBy: 'labCard', lockedText: 'LEVEL 4 — card required', tex: 'blueMetal',
      onOpen: () => { st.setFlag('c3_lab_open'); void w.game.dialogue.play('c3_lab'); } });
    sign(w, 'c3_labsign', V(0, 2.75, 99.88), Math.PI, ['LABORATORIES — LEVEL 4'], [2, 0.3], '#2a0d0d', '#ff9c8a');
    corridor(w, 'labLift', 'z', 0, 100, 106, { width: 2.4 });
    w.trigger({ id: 'c3_exit', pos: V(0, 0, 104.5), radius: 1.6, when: () => st.is('c3_lab_open'), onEnter: () => w.game.completeChapter(3) });
  },

  spawn() { return { pos: V(0, 0.1, 1), yaw: 0 }; },

  async onStart(w, first) {
    if (!first) return;
    w.ui.toast('Underground', 'Emergency lighting only. Your flashlight is your best friend here.', 'flashlight');
  },

  async radioAction(w) {
    w.audio.play('amb_static', { volume: 0.4 });
    w.ui.toast('Radio', w.state.is('c3_tomas_contact') ? 'Tomas is quiet — saving his strength.' : 'Faint breathing on the band — someone below, close by.', 'radio');
  },
};
