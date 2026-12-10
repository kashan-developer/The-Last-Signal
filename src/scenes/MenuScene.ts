import { Color3, FreeCamera, MeshBuilder, PointLight, Scene, Vector3, type AbstractEngine } from '@babylonjs/core';
import { Materials } from '../rendering/Materials';
import { Terrain } from '../environments/Terrain';
import { Vegetation } from '../environments/Vegetation';
import { Atmosphere } from '../environments/Atmosphere';

/** Lightweight animated main-menu backdrop: stormy forest road, distant transmission tower, rain, lightning. */
export class MenuScene {
  scene: Scene;
  camera: FreeCamera;
  private t = 0;
  private atmo: Atmosphere;
  private beacon: PointLight | null = null;
  onLightning: ((s: number) => void) | null = null;

  constructor(engine: AbstractEngine, private particleQuality: number) {
    this.scene = new Scene(engine);
    this.camera = new FreeCamera('menuCam', new Vector3(0, 2.2, -30), this.scene);
    this.camera.minZ = 0.1; this.camera.maxZ = 600; this.camera.fov = 0.85;
    this.atmo = new Atmosphere(this.scene, engine);
  }

  async build(): Promise<void> {
    const s = this.scene; const mats = new Materials(s);
    this.atmo.setup({ hdri: 'nightMoon', envIntensity: 0.25, fogDensity: 0.018, fogColor: new Color3(0.05, 0.06, 0.08), moonIntensity: 0.35, ambient: 0.12 });
    const road: [number, number][] = [[0, -80], [2, -30], [-3, 10], [4, 60], [0, 140]];
    const terrain = new Terrain({ size: 260, resolution: 110, seed: 4, amplitude: 9, frequency: 0.018, center: [0, 30], flatten: [{ pts: road, width: 9, falloff: 6 }], rim: { start: 0.55, height: 55 } });
    terrain.build(s, mats.surface('forestGround', { uScale: 1, wet: 0.6 }));
    terrain.ribbon(s, road, 6.5, mats.surface('asphalt', { uScale: 1, wet: 0.9 }), { uvScale: 6 });
    const veg = new Vegetation(s, mats);
    veg.forest(Math.round(260 * Math.max(0.4, this.particleQuality)), (r) => {
      const x = (r() - 0.5) * 240, z = -60 + r() * 200;
      const d = Math.min(...road.map(([rx, rz]) => Math.hypot(x - rx, z - rz)));
      if (Math.abs(x - (z < 10 ? -1 : 2)) < 8 || d < 7) return null;
      return { x, y: terrain.height(x, z), z };
    }, { seed: 21 });
    // distant tower silhouette with blinking beacon
    const tower = MeshBuilder.CreateCylinder('tower', { height: 46, diameterTop: 0.6, diameterBottom: 4, tessellation: 4 }, s);
    tower.position.set(24, terrain.height(24, 120) + 23, 120); tower.material = mats.surface('rustyMetal', {});
    const beaconBulb = MeshBuilder.CreateSphere('beacon', { diameter: 0.8 }, s);
    beaconBulb.position = tower.position.add(new Vector3(0, 23.5, 0));
    beaconBulb.material = mats.plain('beaconMat', new Color3(1, 0.1, 0.05), 0.4, 0, { emissive: new Color3(3, 0.2, 0.1) });
    this.beacon = new PointLight('beaconLight', beaconBulb.position.clone(), s); this.beacon.diffuse = new Color3(1, 0.1, 0.05); this.beacon.range = 40;
    this.atmo.startRain(this.camera, this.particleQuality);
    this.atmo.onLightning = (st) => this.onLightning?.(st);
    this.atmo.enableLightning(6, 16);
    await s.whenReadyAsync();
  }

  update(dt: number): void {
    this.t += dt;
    const z = -30 + Math.sin(this.t * 0.03) * 10 + this.t * 0.15 % 0.0001;
    this.camera.position.set(Math.sin(this.t * 0.05) * 1.5 + 1, 2.1 + Math.sin(this.t * 0.4) * 0.05, z);
    this.camera.setTarget(new Vector3(6, 6, 80));
    if (this.beacon) { const on = Math.sin(this.t * 3) > 0.3; this.beacon.intensity = on ? 30 : 0; this.scene.getMeshByName('beacon')?.setEnabled(on); }
  }

  dispose(): void { this.atmo.dispose(); this.scene.dispose(); }
}
