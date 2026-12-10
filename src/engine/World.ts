import {
  Color3, Light, Mesh, MeshBuilder, PointLight, SpotLight, TransformNode, Vector3, type Scene, type AbstractMesh, ShadowGenerator, CascadedShadowGenerator,
} from '@babylonjs/core';
import { Materials } from '../rendering/Materials';
import { AssetLibrary, type PlaceOptions } from '../environments/AssetLibrary';
import { Buildings } from '../environments/Buildings';
import { Vegetation } from '../environments/Vegetation';
import { Atmosphere } from '../environments/Atmosphere';
import type { Terrain } from '../environments/Terrain';
import { PlayerController } from '../player/PlayerController';
import { InteractionSystem, tween, type Interactable } from '../interaction/InteractionSystem';
import { CinematicDirector } from '../cinematics/CinematicDirector';
import type { Game } from './Game';
import type { ModelKey, TextureKey } from '../config/assets';
import type { Handle } from '../audio/AudioManager';
import type { Puzzle } from '../puzzles/PuzzleBase';
import { ITEMS } from '../config/items';
import { evidenceById } from '../config/evidence';
import { DIFFICULTIES } from '../config/game';

export interface DoorOptions {
  id: string; pos: Vector3; rotY: number; width?: number; height?: number; tex?: TextureKey; tint?: Color3;
  lockedBy?: string; // item id
  lockedUntil?: () => boolean; lockedText?: string; lockedDialogue?: string;
  onOpen?: () => void; swing?: 1 | -1; metal?: boolean; startOpen?: boolean; slide?: boolean;
}
export interface PickupOptions { id: string; item?: string; count?: number; model?: ModelKey; pos: Vector3; rotY?: number; scale?: number; prompt?: string; onPick?: () => void; extra?: boolean; flag?: string; mesh?: AbstractMesh | TransformNode; evidence?: string; }
export interface TriggerOptions { id: string; pos: Vector3; radius: number; height?: number; once?: boolean; when?: () => boolean; onEnter: () => void | Promise<void>; persist?: boolean; }
interface Trigger extends TriggerOptions { inside: boolean; fired: boolean; }
interface Hazard { pos: Vector3; radius: number; dps: number; when: () => boolean; kind: string; protectedBy?: string; warned: boolean; }

/**
 * Runtime context for one chapter: owns its Scene and every per-chapter system. Chapters build their
 * environment and gameplay using these helpers; everything is disposed with the scene on chapter change.
 */
export class World {
  mats: Materials;
  assets: AssetLibrary;
  buildings: Buildings;
  veg: Vegetation;
  atmo: Atmosphere;
  player: PlayerController;
  interactions: InteractionSystem;
  cine: CinematicDirector;
  terrain: Terrain | null = null;
  shadowGen: ShadowGenerator | CascadedShadowGenerator | null = null;
  private triggers: Trigger[] = [];
  private hazards: Hazard[] = [];
  private updaters: ((dt: number) => void)[] = [];
  private loops: Handle[] = [];
  lights: PointLight[] = [];
  disposed = false;

  constructor(public game: Game, public scene: Scene) {
    this.mats = new Materials(scene);
    this.mats.lowTextures = game.settings.value.graphics.textureQuality === 'low';
    this.assets = new AssetLibrary(scene);
    this.buildings = new Buildings(scene, this.mats);
    this.veg = new Vegetation(scene, this.mats);
    this.atmo = new Atmosphere(scene, game.engine);
    this.player = new PlayerController(scene, game.input, game.audio);
    this.interactions = new InteractionSystem(scene, this.player, game.settings.value.graphics.preset !== 'low');
    this.cine = new CinematicDirector(scene, game.ui, game.dialogue, game.gfx, () => this.player.camera);
  }

  get state() { return this.game.state; }
  get audio() { return this.game.audio; }
  get ui() { return this.game.ui; }
  get gfxSettings() { return this.game.settings.value.graphics; }
  get difficulty() { return DIFFICULTIES[this.state.run.difficulty]; }

  onUpdate(fn: (dt: number) => void): void { this.updaters.push(fn); }

  update(dt: number): void {
    const p = this.player.position;
    for (const t of this.triggers) {
      if (t.fired && t.once !== false) continue;
      const dx = p.x - t.pos.x, dz = p.z - t.pos.z, dy = p.y - t.pos.y;
      const inside = dx * dx + dz * dz <= t.radius * t.radius && Math.abs(dy) <= (t.height ?? 6);
      if (inside && !t.inside && (t.when?.() ?? true)) { t.fired = true; if (t.persist !== false) this.state.setFlag(`trigger:${t.id}`); void t.onEnter(); }
      t.inside = inside;
    }
    for (const hz of this.hazards) {
      if (!hz.when()) continue;
      const d = Vector3.Distance(p, hz.pos);
      if (d < hz.radius * 1.8 && !hz.warned) { hz.warned = true; this.player.flashlightFlicker = 0.6; }
      if (d < hz.radius) {
        if (hz.protectedBy && this.state.has(hz.protectedBy)) continue;
        this.game.damage(hz.dps * dt * (1 - d / hz.radius * 0.5), hz.kind);
      } else if (d > hz.radius * 2.2 && hz.warned) { hz.warned = false; this.player.flashlightFlicker = 0; }
    }
    for (const u of this.updaters) u(dt);
    // light LOD: only lights near the player are evaluated by shaders
    for (const l of this.lights) {
      const want = l.metadata?.want ?? true;
      const near = Vector3.DistanceSquared(l.position, p) < (l.range + 18) ** 2;
      const on = want && near;
      if (l.isEnabled() !== on) l.setEnabled(on);
    }
  }

  // ---------------- lighting helpers ----------------
  setupShadows(dir: boolean): void {
    const q = this.gfxSettings.shadowQuality;
    if (q >= 2 && dir) {
      const csm = new CascadedShadowGenerator(q === 3 ? 2048 : 1024, this.atmo.moon);
      csm.numCascades = q === 3 ? 3 : 2; csm.lambda = 0.85; csm.shadowMaxZ = Math.min(90, this.gfxSettings.viewDistance); csm.stabilizeCascades = true;
      csm.usePercentageCloserFiltering = true; csm.filteringQuality = ShadowGenerator.QUALITY_MEDIUM; csm.bias = 0.004; csm.normalBias = 0.02;
      csm.transparencyShadow = true;
      this.assets.shadowCasters.forEach((m) => csm.addShadowCaster(m, false));
      this.shadowGen = csm;
    }
    if (q >= 1) this.player.enableFlashShadows(this.assets.shadowCasters.concat(this.extraCasters), q >= 3 ? 1024 : 512);
  }
  extraCasters: AbstractMesh[] = [];
  addCaster(...m: AbstractMesh[]): void { this.extraCasters.push(...m); }

  pointLight(name: string, pos: Vector3, color: Color3, intensity: number, range: number, opts: { flicker?: number; when?: () => boolean } = {}): PointLight {
    const l = new PointLight(name, pos, this.scene);
    // range-based (artist) falloff: intensities behave predictably with PBR instead of inverse-square
    l.falloffType = Light.FALLOFF_STANDARD;
    l.diffuse = color; l.specular = color.scale(0.5); l.intensity = intensity; l.range = range;
    const base = intensity;
    l.metadata = { want: true };
    if (opts.flicker || opts.when) this.onUpdate(() => {
      const on = opts.when?.() ?? true;
      l.metadata.want = on;
      if (on && opts.flicker) l.intensity = Math.random() < opts.flicker * 0.05 ? base * (0.15 + Math.random() * 0.4) : base;
    });
    this.lights.push(l);
    return l;
  }

  /** A visible lamp: emissive bulb + point light. */
  lamp(name: string, pos: Vector3, color: Color3, intensity: number, range: number, opts: { flicker?: number; when?: () => boolean; size?: number } = {}): PointLight {
    const bulb = MeshBuilder.CreateSphere(`${name}_bulb`, { diameter: opts.size ?? 0.12, segments: 8 }, this.scene);
    bulb.position.copyFrom(pos); bulb.isPickable = false;
    const m = this.mats.plain(`${name}_bulbmat`, color, 0.3, 0, { emissive: color.scale(2.5) });
    bulb.material = m;
    const l = this.pointLight(name, pos, color, intensity, range, opts);
    if (opts.when) this.onUpdate(() => bulb.setEnabled(!!l.metadata.want));
    return l;
  }

  /** Rotating emergency beacon (spot light that sweeps). */
  beacon(name: string, pos: Vector3, color = new Color3(1, 0.15, 0.05), when: () => boolean = () => true): SpotLight {
    const s = new SpotLight(name, pos, new Vector3(1, -0.3, 0), Math.PI / 3, 6, this.scene);
    s.diffuse = color; s.intensity = 18; s.range = 16;
    let a = 0;
    this.onUpdate((dt) => { const on = when(); s.setEnabled(on); a += dt * 3.5; s.direction.set(Math.cos(a), -0.35, Math.sin(a)); });
    const housing = MeshBuilder.CreateCylinder(`${name}_h`, { diameter: 0.18, height: 0.14 }, this.scene);
    housing.position.copyFrom(pos); housing.material = this.mats.plain(`${name}_hm`, color, 0.3, 0, { emissive: color.scale(1.2), alpha: 0.9 });
    return s;
  }

  // ---------------- sound ----------------
  sound(key: string, pos: Vector3, opts: { volume?: number; when?: () => boolean } = {}): Handle {
    const h = this.audio.play(key, { position: pos, volume: opts.volume, loop: true, fadeIn: 1 });
    this.loops.push(h);
    if (opts.when) { let on = true; this.onUpdate(() => { const want = opts.when!(); if (want !== on) { on = want; h.setVolume(want ? opts.volume ?? 1 : 0, 0.6); } }); }
    return h;
  }

  // ---------------- gameplay helpers ----------------
  place(key: ModelKey, pos: Vector3, o: PlaceOptions = {}): TransformNode { return this.assets.place(key, pos, o); }

  trigger(o: TriggerOptions): void {
    const fired = o.persist !== false && this.state.is(`trigger:${o.id}`);
    this.triggers.push({ ...o, inside: false, fired: fired && o.once !== false });
  }

  hazard(pos: Vector3, radius: number, dps: number, kind: string, when: () => boolean = () => true, protectedBy?: string): void {
    this.hazards.push({ pos, radius, dps, kind, when, protectedBy, warned: false });
  }

  register(i: Interactable): Interactable { return this.interactions.register(i); }

  /** Collectible item / evidence. Persisted: once picked it never respawns. */
  pickup(o: PickupOptions): TransformNode | null {
    const flag = o.flag ?? `picked:${o.id}`;
    if (this.state.is(flag)) return null;
    if (o.extra && !this.difficulty.extraSupplies) return null;
    const node = o.mesh ?? (o.model ? this.place(o.model, o.pos, { rotY: o.rotY, scale: o.scale, collider: false, pickable: true, unique: true }) : null);
    if (!node) return null;
    const name = o.item ? ITEMS[o.item]?.name : o.evidence ? evidenceById(o.evidence)?.title : o.id;
    this.interactions.registerNode(node, {
      id: o.id,
      prompt: o.prompt ?? (o.evidence ? `Read ${name}` : `Take ${name}`),
      onInteract: () => {
        this.interactions.unregister(o.id);
        node.setEnabled(false);
        this.state.setFlag(flag);
        if (o.item) { this.state.addItem(o.item, o.count ?? 1); this.audio.play(ITEMS[o.item].kind === 'key' ? 'key_pickup' : 'item_pickup'); this.ui.toast('Item', `${ITEMS[o.item].name}${(o.count ?? 1) > 1 ? ` ×${o.count}` : ''}`, ITEMS[o.item].icon); }
        if (o.evidence) this.game.collectEvidence(o.evidence);
        o.onPick?.();
      },
    });
    return node;
  }

  /** A readable document that goes to the journal (stays in the world, re-readable). */
  document(id: string, evidence: string, model: ModelKey, pos: Vector3, rotY = 0, onRead?: () => void, scale = 1): TransformNode {
    const node = this.place(model, pos, { rotY, collider: false, pickable: true, unique: true, scale });
    this.interactions.registerNode(node, { id, prompt: () => `Read ${evidenceById(evidence)?.title ?? 'document'}`, onInteract: async () => { this.audio.play('paper'); this.game.collectEvidence(evidence); await this.game.screens.readDocument(evidence); onRead?.(); } });
    return node;
  }

  /** Hinged (or sliding) door with collision, sound, lock and persistent state. */
  door(o: DoorOptions): { node: TransformNode; open: () => Promise<void>; isOpen: () => boolean } {
    const w = o.width ?? 0.95, hgt = o.height ?? 2.1;
    const hinge = new TransformNode(`door_${o.id}`, this.scene);
    hinge.position.copyFrom(o.pos); hinge.rotation.y = o.rotY;
    const leaf = MeshBuilder.CreateBox(`door_${o.id}_leaf`, { width: w, height: hgt, depth: 0.06 }, this.scene);
    leaf.parent = hinge; leaf.position.set(o.slide ? 0 : w / 2, hgt / 2, 0);
    leaf.material = this.mats.surface(o.tex ?? (o.metal ? 'metalPlate' : 'cabinetWood'), { tint: o.tint });
    leaf.checkCollisions = true; leaf.receiveShadows = true;
    const handle = MeshBuilder.CreateCylinder(`door_${o.id}_handle`, { diameter: 0.05, height: 0.14 }, this.scene);
    handle.parent = leaf; handle.rotation.z = Math.PI / 2; handle.position.set(o.slide ? 0 : w / 2 - 0.12, 0, 0.06);
    handle.material = this.mats.plain('brass', new Color3(0.6, 0.48, 0.25), 0.35, 1);
    // world-space hinge position: shift so the door is centred on o.pos
    if (!o.slide) { const off = new Vector3(-w / 2, 0, 0); hinge.position.addInPlace(Vector3.TransformNormal(off, hinge.computeWorldMatrix(true))); }
    this.addCaster(leaf);
    const flag = `door:${o.id}`;
    let open = this.state.is(flag) || !!o.startOpen;
    const swing = (o.swing ?? 1) * (Math.PI / 2) * 0.92;
    const apply = () => { if (o.slide) leaf.position.x = open ? w * 0.95 : 0; else leaf.rotation.y = open ? -swing : 0; };
    apply();
    const doOpen = async () => {
      if (open) return;
      open = true; this.state.setFlag(flag);
      this.audio.play(o.metal ? 'card_scan' : 'door_open', { position: o.pos });
      if (o.slide) await tween(leaf, 'position.x', w * 0.95, 1.1, this.scene); else await tween(leaf, 'rotation.y', -swing, 1.0, this.scene);
      o.onOpen?.();
    };
    this.interactions.register({
      id: `door_${o.id}`, meshes: [leaf, handle],
      prompt: () => (open ? 'Close' : isLocked() ? (o.lockedText ?? 'Locked') : 'Open'),
      onInteract: async () => {
        if (!open && isLocked()) { this.audio.play('door_locked', { position: o.pos }); if (o.lockedDialogue) await this.game.dialogue.play(o.lockedDialogue); else this.ui.toast('Locked', o.lockedText ?? 'It won\'t budge.', 'lock'); return; }
        if (!open && o.lockedBy && this.state.has(o.lockedBy)) this.ui.toast('Unlocked', `Used ${ITEMS[o.lockedBy].name}`, ITEMS[o.lockedBy].icon);
        if (open) { open = false; this.audio.play('door_close', { position: o.pos }); if (o.slide) await tween(leaf, 'position.x', 0, 1.0, this.scene); else await tween(leaf, 'rotation.y', 0, 0.8, this.scene); }
        else await doOpen();
      },
    });
    const isLocked = () => (o.lockedBy ? !this.state.has(o.lockedBy) && !this.state.is(flag) : false) || (o.lockedUntil ? !o.lockedUntil() : false);
    return { node: hinge, open: doOpen, isOpen: () => open };
  }

  /** Interactive object that opens a puzzle; persists solved state as flag `puzzle:<id>`. */
  puzzleStation(id: string, node: TransformNode | AbstractMesh, prompt: string, make: () => Puzzle | null, onSolved: () => void | Promise<void>, opts: { requires?: () => string | null } = {}): void {
    this.interactions.registerNode(node, {
      id: `station_${id}`, prompt: () => (this.state.is(`puzzle:${id}`) ? `${prompt} (done)` : prompt),
      enabled: () => !this.state.is(`puzzle:${id}`),
      onInteract: async () => {
        const missing = opts.requires?.();
        if (missing) { this.audio.play('door_locked'); this.ui.toast('Not yet', missing, 'lock'); return; }
        const p = make(); if (!p) return;
        this.game.setGameplayPaused(true, 'puzzle');
        const ok = await p.open();
        this.game.setGameplayPaused(false, 'puzzle');
        if (ok) { this.game.puzzleSolved(id); await onSolved(); }
      },
    });
  }

  /** Invisible box collider (walls, blockers, edges). */
  blocker(name: string, pos: Vector3, size: [number, number, number], rotY = 0): Mesh {
    const b = MeshBuilder.CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, this.scene);
    b.position.copyFrom(pos); b.rotation.y = rotY; b.isVisible = false; b.checkCollisions = true; b.isPickable = false;
    return b;
  }

  dispose(): void {
    this.disposed = true;
    this.loops.forEach((h) => h.stop(0.5));
    this.atmo.dispose();
    this.interactions.dispose();
    this.player.dispose();
    this.assets.dispose();
    this.scene.dispose();
  }
}
