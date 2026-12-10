import {
  Color3, Color4, DirectionalLight, DynamicTexture, HDRCubeTexture, HemisphericLight, Mesh, MeshBuilder, ParticleSystem, GPUParticleSystem,
  Scene, StandardMaterial, Texture, Vector3, type Camera, type AbstractEngine, type Observer,
} from '@babylonjs/core';
import { ENVIRONMENTS, type EnvironmentKey } from '../config/assets';
import { makeNoise2D, rng } from '../utils/math';

export interface AtmosphereOptions {
  hdri: EnvironmentKey; envIntensity: number; fogDensity: number; fogColor: Color3;
  moonIntensity: number; moonDir?: Vector3; ambient: number; skyTint?: Color3; skybox?: boolean;
}

/**
 * Sky, image-based lighting, moonlight, fog, rain and lightning. The HDRI (Poly Haven, CC0) provides
 * reflections/ambient; a procedural storm-cloud dome replaces the clear HDRI sky visually.
 */
export class Atmosphere {
  moon!: DirectionalLight;
  hemi!: HemisphericLight;
  sky: Mesh | null = null;
  rain: ParticleSystem | GPUParticleSystem | null = null;
  private rainObs: Observer<Scene> | null = null;
  private lightningTimer = 0;
  private skyMat: StandardMaterial | null = null;
  onLightning: ((strength: number, distance: number) => void) | null = null;
  lightningEnabled = false;
  private baseMoon = 0;
  private baseSky = new Color3();

  constructor(private scene: Scene, private engine: AbstractEngine) {}

  setup(o: AtmosphereOptions): void {
    const s = this.scene;
    const env = new HDRCubeTexture(ENVIRONMENTS[o.hdri], s, 128, false, true, false, true);
    s.environmentTexture = env; s.environmentIntensity = o.envIntensity;
    s.fogMode = Scene.FOGMODE_EXP2; s.fogDensity = o.fogDensity; s.fogColor = o.fogColor;
    s.ambientColor = new Color3(o.ambient, o.ambient, o.ambient * 1.2);
    this.moon = new DirectionalLight('moon', o.moonDir ?? new Vector3(-0.4, -1, 0.35), s);
    this.moon.intensity = o.moonIntensity; this.moon.diffuse = new Color3(0.62, 0.7, 0.95); this.moon.specular = new Color3(0.4, 0.45, 0.6);
    this.baseMoon = o.moonIntensity;
    this.hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), s);
    this.hemi.intensity = o.ambient; this.hemi.diffuse = new Color3(0.35, 0.42, 0.6); this.hemi.groundColor = new Color3(0.05, 0.05, 0.06); this.hemi.specular = Color3.Black();
    if (o.skybox !== false) this.buildSky(o.skyTint ?? new Color3(0.07, 0.08, 0.11));
  }

  /** Overcast storm dome with fBm clouds painted into a texture. */
  private buildSky(tint: Color3): void {
    const S = 512; const dt = new DynamicTexture('cloudsTex', { width: S * 2, height: S }, this.scene, true);
    const ctx = dt.getContext() as unknown as CanvasRenderingContext2D;
    const img = ctx.createImageData(S * 2, S);
    const { fbm } = makeNoise2D(9);
    for (let y = 0; y < S; y++) for (let x = 0; x < S * 2; x++) {
      const u = x / (S * 2), v = y / S;
      // seamless in u by sampling a circle
      const a = u * Math.PI * 2; const nx = Math.cos(a) * 3, nz = Math.sin(a) * 3;
      let c = fbm(nx + v * 4, nz + v * 7, 6) * 0.5 + 0.5;
      c = Math.pow(c, 1.6);
      const horizon = Math.max(0, 1 - Math.abs(v - 0.5) * 2.2);
      const val = 0.25 + c * 0.75 + horizon * 0.25;
      const i = (y * S * 2 + x) * 4;
      img.data[i] = Math.min(255, tint.r * 255 * val * 2.2); img.data[i + 1] = Math.min(255, tint.g * 255 * val * 2.2); img.data[i + 2] = Math.min(255, tint.b * 255 * val * 2.4); img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0); dt.update();
    const sky = MeshBuilder.CreateSphere('sky', { diameter: 900, segments: 16, sideOrientation: Mesh.BACKSIDE }, this.scene);
    const mat = new StandardMaterial('skyMat', this.scene);
    mat.emissiveTexture = dt; mat.diffuseColor = Color3.Black(); mat.specularColor = Color3.Black(); mat.disableLighting = true; mat.fogEnabled = false;
    (mat.emissiveTexture as Texture).uScale = 1; mat.emissiveColor = Color3.Black(); // emissiveColor is ADDED to the texture
    sky.material = mat; sky.infiniteDistance = true; sky.isPickable = false; sky.applyFog = false;
    this.sky = sky; this.skyMat = mat; this.baseSky = mat.emissiveColor.clone();
    this.scene.onBeforeRenderObservable.add(() => { (dt as Texture).uOffset += this.engine.getDeltaTime() * 0.0000025; });
  }

  /** Rain that follows the camera. GPU particles where supported, CPU fallback otherwise. */
  startRain(camera: Camera, quality: number, intensity = 1): void {
    this.stopRain();
    const count = Math.floor(6000 * quality * intensity);
    const tex = this.rainTexture();
    const useGPU = GPUParticleSystem.IsSupported && quality > 0.5;
    const ps = useGPU ? new GPUParticleSystem('rain', { capacity: count }, this.scene) : new ParticleSystem('rain', Math.min(count, 2500), this.scene);
    ps.particleTexture = tex;
    ps.emitter = camera.position.clone();
    ps.minEmitBox = new Vector3(-14, 9, -14); ps.maxEmitBox = new Vector3(14, 12, 14);
    ps.direction1 = new Vector3(-0.6, -18, 0.3); ps.direction2 = new Vector3(-0.3, -22, 0.6);
    ps.minEmitPower = 1; ps.maxEmitPower = 1.2; ps.updateSpeed = 0.016;
    ps.minLifeTime = 0.55; ps.maxLifeTime = 0.7;
    ps.minSize = 0.035; ps.maxSize = 0.05; ps.minScaleY = 9; ps.maxScaleY = 13;
    ps.emitRate = count / 0.6;
    ps.color1 = new Color4(0.6, 0.65, 0.75, 0.35); ps.color2 = new Color4(0.5, 0.55, 0.65, 0.25); ps.colorDead = new Color4(0.5, 0.5, 0.6, 0);
    ps.blendMode = ParticleSystem.BLENDMODE_ADD;
    ps.billboardMode = ParticleSystem.BILLBOARDMODE_STRETCHED; ps.isBillboardBased = true;
    ps.gravity = new Vector3(0, -9.8, 0);
    ps.start();
    this.rain = ps;
    this.rainObs = this.scene.onBeforeRenderObservable.add(() => { (ps.emitter as Vector3).copyFrom(camera.globalPosition); });
  }

  private rainTexture(): Texture {
    const dt = new DynamicTexture('rainTex', { width: 16, height: 64 }, this.scene, false);
    const ctx = dt.getContext() as unknown as CanvasRenderingContext2D;
    const g = ctx.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(220,230,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(6, 0, 4, 64); dt.hasAlpha = true; dt.update();
    return dt;
  }

  stopRain(): void { this.rain?.dispose(); this.rain = null; this.rainObs?.remove(); this.rainObs = null; }

  /** Random lightning strikes; callback lets the game flash exposure + schedule thunder. */
  enableLightning(minGap = 9, maxGap = 22): void {
    this.lightningEnabled = true;
    const r = rng(Date.now() & 0xffff);
    const schedule = () => { this.lightningTimer = window.setTimeout(() => { if (!this.lightningEnabled) return; this.strike(0.6 + r() * 0.8, 0.3 + r() * 0.7); schedule(); }, (minGap + r() * (maxGap - minGap)) * 1000); };
    schedule();
  }

  strike(strength = 1, distance = 0.5): void {
    if (!this.moon) return;
    const peak = this.baseMoon + strength * 3.2;
    const steps = [peak, this.baseMoon, peak * 0.7, this.baseMoon + strength * 0.4, this.baseMoon];
    const durs = [60, 70, 50, 180, 0];
    let i = 0;
    const next = () => {
      if (i >= steps.length || !this.moon) return;
      this.moon.intensity = steps[i];
      if (this.skyMat) this.skyMat.emissiveColor = this.baseSky.add(new Color3(0.5, 0.55, 0.65).scale(Math.max(0, steps[i] - this.baseMoon) * 0.35));
      setTimeout(next, durs[i++]);
    };
    next();
    this.onLightning?.(strength, distance);
  }

  disableLightning(): void { this.lightningEnabled = false; clearTimeout(this.lightningTimer); }

  dispose(): void { this.disableLightning(); this.stopRain(); }
}
