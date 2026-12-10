import { Color3, Mesh, MeshBuilder, Ray, Scene, SpotLight, UniversalCamera, Vector3, ShadowGenerator, type AbstractMesh } from '@babylonjs/core';
import { PLAYER, FLASHLIGHT } from '../config/game';
import type { InputManager } from '../input/InputManager';
import type { AudioManager } from '../audio/AudioManager';
import { clamp, damp } from '../utils/math';

export interface PlayerTuning { batteryDrain: number; staminaDrain: number; staminaRegen: number; }

/**
 * First-person controller: capsule-ish ellipsoid collisions via moveWithCollisions, gravity, ground
 * detection, slopes/stairs (ramps), sprint with stamina, crouch with head-room check, jump, fall damage,
 * head bob and camera shake (both optional), surface-aware footsteps, and the flashlight.
 */
export class PlayerController {
  body: Mesh;
  camera: UniversalCamera;
  flashlight: SpotLight;
  flashShadow: ShadowGenerator | null = null;
  yaw = 0; pitch = 0;
  velocity = new Vector3();
  vy = 0;
  grounded = false;
  crouching = false;
  stamina = 1;
  exhausted = false;
  frozen = false; // cinematics / UI
  noclip = false;
  /** seated (e.g. in a car): position locked, look allowed, eye height relative to seat point */
  seat: { pos: Vector3; eye: number } | null = null;
  headBob = true; cameraShake = true; invertY = false;
  mouseSens = 1; touchSens = 1;
  private bobPhase = 0;
  private eye: number = PLAYER.eyeHeight;
  private stepAccum = 0;
  private shake = 0;
  private airTime = 0;
  private lastPos = new Vector3();
  distanceWalked = 0;
  surface = 'grass';
  onLand: ((speed: number) => void) | null = null;
  onExhausted: (() => void) | null = null;
  tuning: PlayerTuning = { batteryDrain: 1 / 300, staminaDrain: 0.18, staminaRegen: 0.22 };
  flashlightFlicker = 0;

  constructor(private scene: Scene, private input: InputManager, private audio: AudioManager) {
    this.body = MeshBuilder.CreateCapsule('player', { height: PLAYER.height, radius: PLAYER.radius }, scene);
    this.body.isVisible = false; this.body.isPickable = false;
    this.body.ellipsoid = new Vector3(PLAYER.radius, PLAYER.height / 2, PLAYER.radius);
    this.body.ellipsoidOffset = new Vector3(0, PLAYER.height / 2, 0);
    this.body.checkCollisions = false; // the player itself is not an obstacle
    this.camera = new UniversalCamera('playerCam', new Vector3(0, PLAYER.eyeHeight, 0), scene);
    this.camera.inputs.clear();
    this.camera.minZ = 0.05; this.camera.maxZ = 400; this.camera.fov = 1.15;
    this.camera.parent = this.body;
    scene.activeCamera = this.camera;
    scene.collisionsEnabled = true;

    this.flashlight = new SpotLight('flashlight', new Vector3(0.18, -0.15, 0.1), new Vector3(0, -0.02, 1), FLASHLIGHT.angle, 18, scene);
    this.flashlight.parent = this.camera;
    this.flashlight.diffuse = new Color3(1, 0.93, 0.8); this.flashlight.specular = new Color3(0.6, 0.55, 0.5);
    this.flashlight.intensity = 0; this.flashlight.range = FLASHLIGHT.range;
    this.flashlight.angle = FLASHLIGHT.angle; this.flashlight.innerAngle = FLASHLIGHT.angle * 0.55;
  }

  get position() { return this.body.position; }
  get eyePosition() { return this.camera.globalPosition; }
  forward(): Vector3 { return this.camera.getDirection(Vector3.Forward()); }

  teleport(p: Vector3, yaw = this.yaw, pitch = 0): void {
    this.body.position.copyFrom(p); this.yaw = yaw; this.pitch = pitch; this.vy = 0; this.velocity.setAll(0);
    this.body.rotation.y = yaw; this.camera.rotation.x = pitch; this.lastPos.copyFrom(p);
    this.body.computeWorldMatrix(true);
  }

  enableFlashShadows(casters: AbstractMesh[], size: number): void {
    this.flashShadow?.dispose();
    this.flashShadow = new ShadowGenerator(size, this.flashlight);
    this.flashShadow.usePercentageCloserFiltering = true; this.flashShadow.bias = 0.0008; this.flashShadow.normalBias = 0.02;
    this.flashShadow.transparencyShadow = true;
    casters.forEach((c) => this.flashShadow!.addShadowCaster(c, false));
  }

  setFlashlight(on: boolean, battery: number): void {
    const level = battery <= 0 ? 0 : battery < FLASHLIGHT.lowBatteryThreshold ? 0.35 + battery * 3 : 1;
    this.flashlight.intensity = on ? FLASHLIGHT.intensity * level : 0;
  }

  addShake(amount: number): void { if (this.cameraShake) this.shake = Math.min(1, this.shake + amount); }

  private groundCheck(): { hit: boolean; dist: number; mesh: AbstractMesh | null } {
    const origin = this.body.position.add(new Vector3(0, 0.5, 0));
    const ray = new Ray(origin, Vector3.Down(), 0.75);
    const pick = this.scene.pickWithRay(ray, (m) => m.isEnabled() && (m.checkCollisions || m.name.startsWith('terrain')) && m !== this.body);
    return { hit: !!pick?.hit, dist: pick?.distance ?? Infinity, mesh: pick?.pickedMesh ?? null };
  }

  private headroom(): boolean {
    const ray = new Ray(this.body.position.add(new Vector3(0, 0.9, 0)), Vector3.Up(), PLAYER.height - 0.8);
    return !this.scene.pickWithRay(ray, (m) => m.checkCollisions && m !== this.body)?.hit;
  }

  toggleCrouch(): void { if (this.crouching && !this.headroom()) return; this.crouching = !this.crouching; this.body.ellipsoid.y = this.crouching ? 0.6 : PLAYER.height / 2; this.body.ellipsoidOffset.y = this.body.ellipsoid.y; }
  jump(): void { if (this.grounded && !this.crouching && !this.frozen && this.stamina > 0.1) { this.vy = PLAYER.jumpVelocity; this.grounded = false; this.stamina -= 0.08; this.audio.play('jump'); } }

  update(dt: number): void {
    dt = Math.min(dt, 0.05);
    // ----- look -----
    const look = this.input.consumeLook();
    const sens = (this.input.lastDevice === 'touch' ? 0.0042 * this.touchSens : 0.0022 * this.mouseSens);
    if (!this.frozen) {
      this.yaw += look.x * sens;
      this.pitch = clamp(this.pitch + look.y * sens * (this.invertY ? -1 : 1), -1.45, 1.45);
    }
    this.body.rotation.y = this.yaw;
    if (this.seat) {
      this.body.position.copyFrom(this.seat.pos); this.velocity.setAll(0); this.vy = 0; this.grounded = true;
      this.camera.position.set(0, this.seat.eye, 0); this.camera.rotation.x = this.pitch; this.camera.rotation.z = 0;
      this.lastPos.copyFrom(this.body.position);
      this.audio.setListener(this.camera.globalPosition, this.forward());
      return;
    }

    // ----- move -----
    const mv = this.frozen ? { x: 0, y: 0 } : this.input.move;
    const wantsSprint = this.input.sprint && mv.y > 0.2 && !this.crouching && !this.exhausted;
    const speed = this.crouching ? PLAYER.crouchSpeed : wantsSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    const fwd = new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const right = new Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const target = fwd.scale(mv.y * speed).add(right.scale(mv.x * speed));
    const accel = target.lengthSquared() > 0.01 ? PLAYER.acceleration : PLAYER.deceleration;
    const ctrl = this.grounded ? 1 : 0.35;
    this.velocity.x = damp(this.velocity.x, target.x, accel * ctrl * 0.6, dt);
    this.velocity.z = damp(this.velocity.z, target.z, accel * ctrl * 0.6, dt);

    // stamina
    const moving = Math.hypot(this.velocity.x, this.velocity.z) > 0.3;
    if (wantsSprint && moving) { this.stamina -= this.tuning.staminaDrain * dt; if (this.stamina <= 0) { this.stamina = 0; this.exhausted = true; this.onExhausted?.(); } }
    else { this.stamina = Math.min(1, this.stamina + this.tuning.staminaRegen * dt * (moving ? 0.6 : 1)); if (this.exhausted && this.stamina > 0.35) this.exhausted = false; }

    // gravity & ground
    const g = this.groundCheck();
    const wasGrounded = this.grounded;
    if (this.noclip) { this.vy = 0; }
    else {
      this.vy -= PLAYER.gravity * dt;
      if (g.hit && g.dist <= 0.56 && this.vy <= 0) {
        if (!wasGrounded && this.airTime > 0.15) { const impact = -this.vy; this.onLand?.(impact); this.audio.play('land', { volume: clamp(impact / 8, 0.3, 1) }); this.addShake(clamp(impact / 20, 0, 0.4)); }
        this.grounded = true; this.vy = -1.5; this.airTime = 0;
      } else { this.grounded = false; this.airTime += dt; }
    }
    if (g.mesh?.metadata?.surface) this.surface = g.mesh.metadata.surface;

    const disp = new Vector3(this.velocity.x * dt, this.vy * dt, this.velocity.z * dt);
    if (this.noclip) this.body.position.addInPlace(disp); else this.body.moveWithCollisions(disp);
    // safety net: fell out of the world
    if (this.body.position.y < -60) this.onLand?.(999);

    // ----- camera: crouch, bob, shake -----
    const targetEye = this.crouching ? PLAYER.crouchEyeHeight : PLAYER.eyeHeight;
    this.eye = damp(this.eye, targetEye, 10, dt);
    const hs = Math.hypot(this.velocity.x, this.velocity.z);
    let bobY = 0, bobX = 0;
    if (this.grounded && hs > 0.4) {
      const freq = PLAYER.headBobFrequency * (hs / PLAYER.walkSpeed);
      const prevPhase = this.bobPhase;
      this.bobPhase += dt * freq * Math.PI * 2;
      if (this.headBob) { bobY = Math.abs(Math.sin(this.bobPhase)) * PLAYER.headBobAmount * Math.min(1.5, hs / PLAYER.walkSpeed); bobX = Math.cos(this.bobPhase) * PLAYER.headBobAmount * 0.5; }
      if (Math.floor(prevPhase / Math.PI) !== Math.floor(this.bobPhase / Math.PI)) this.footstep(hs);
    }
    this.shake = Math.max(0, this.shake - dt * 1.8);
    const sh = this.shake * this.shake;
    const t = performance.now() / 1000;
    this.camera.position.set(bobX + Math.sin(t * 41) * sh * 0.04, this.eye + bobY + Math.sin(t * 37) * sh * 0.04, 0);
    this.camera.rotation.x = this.pitch + Math.sin(t * 29) * sh * 0.02;
    this.camera.rotation.z = Math.sin(t * 23) * sh * 0.015;

    const step = Vector3.Distance(this.body.position, this.lastPos);
    if (step < 2) this.distanceWalked += step;
    this.lastPos.copyFrom(this.body.position);

    // flashlight flicker effect when battery is low or near interference
    if (this.flashlight.intensity > 0 && this.flashlightFlicker > 0 && Math.random() < this.flashlightFlicker * dt * 20) {
      const i = this.flashlight.intensity; this.flashlight.intensity = i * 0.2; setTimeout(() => { this.flashlight.intensity = i; }, 40 + Math.random() * 80);
    }

    this.audio.setListener(this.camera.globalPosition, this.forward());
  }

  private footstep(speed: number): void {
    this.stepAccum++;
    const key = ({ grass: 'step_grass', wood: 'step_wood', concrete: 'step_concrete', metal: 'step_metal', water: 'step_water', mud: 'step_grass', asphalt: 'step_concrete' } as Record<string, string>)[this.surface] ?? 'step_concrete';
    this.audio.play(key, { volume: this.crouching ? 0.35 : clamp(speed / PLAYER.walkSpeed, 0.5, 1.3), rate: 0.92 + Math.random() * 0.16 });
  }

  dispose(): void { this.flashShadow?.dispose(); this.flashlight.dispose(); this.camera.dispose(); this.body.dispose(); }
}
