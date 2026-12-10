import {
  Camera, Color4, DefaultRenderingPipeline, ImageProcessingConfiguration, MotionBlurPostProcess, Scene, SSAO2RenderingPipeline,
  VolumetricLightScatteringPostProcess, type AbstractEngine, type Mesh, ColorCurves, Observer,
} from '@babylonjs/core';
import type { GraphicsSettings } from '../config/graphics';

export interface Grade { exposure: number; contrast: number; tint: [number, number, number]; saturation: number; vignette: number; }
export const GRADES: Record<string, Grade> = {
  storm: { exposure: 1.7, contrast: 1.25, tint: [210, 18, 0], saturation: -18, vignette: 2.4 },
  village: { exposure: 1.65, contrast: 1.2, tint: [200, 14, 0], saturation: -22, vignette: 2.2 },
  underground: { exposure: 1.45, contrast: 1.3, tint: [38, 16, 0], saturation: -15, vignette: 2.8 },
  lab: { exposure: 1.35, contrast: 1.2, tint: [180, 10, 0], saturation: -8, vignette: 2.2 },
  finale: { exposure: 1.7, contrast: 1.3, tint: [220, 20, 0], saturation: -25, vignette: 2.6 },
  winterTheme: { exposure: 1.2, contrast: 1.15, tint: [200, 30, 0], saturation: -45, vignette: 2.0 },
  amberTheme: { exposure: 1.1, contrast: 1.25, tint: [30, 30, 0], saturation: -5, vignette: 2.4 },
};

/**
 * Owns post-processing and runtime quality: tone mapping, colour grading, bloom, FXAA/MSAA, grain,
 * SSAO, light rays, optional motion blur and adaptive render resolution.
 */
export class GraphicsManager {
  pipeline: DefaultRenderingPipeline | null = null;
  ssao: SSAO2RenderingPipeline | null = null;
  rays: VolumetricLightScatteringPostProcess | null = null;
  motionBlur: MotionBlurPostProcess | null = null;
  private adaptiveObs: Observer<Scene> | null = null;
  private dynamicScale = 1;
  private fpsSamples: number[] = [];
  private lastFrameTs = 0;
  private flashTimeout = 0;
  grade: Grade = GRADES.storm;
  themeOverride: string | null = null;

  constructor(public engine: AbstractEngine, public settings: GraphicsSettings) {}

  /** Device pixel ratio capped for mobile GPUs. */
  baseScaling(): number {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const s = Math.max(0.4, Math.min(1, this.settings.renderScale * this.dynamicScale));
    return 1 / (dpr * s);
  }

  applyResolution(): void { this.engine.setHardwareScalingLevel(this.baseScaling()); }

  setup(scene: Scene, camera: Camera, grade: Grade, raySource?: Mesh): void {
    this.dispose();
    const g = this.settings;
    this.grade = this.themeOverride ? GRADES[this.themeOverride] ?? grade : grade;
    scene.clearColor = new Color4(0.01, 0.012, 0.02, 1);
    const ip = scene.imageProcessingConfiguration;
    ip.toneMappingEnabled = true;
    ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = this.grade.exposure; ip.contrast = this.grade.contrast;
    ip.vignetteEnabled = true; ip.vignetteWeight = this.grade.vignette; ip.vignetteStretch = 0.4;
    ip.vignetteColor = new Color4(0, 0, 0, 0);
    ip.colorCurvesEnabled = true;
    const curves = new ColorCurves();
    curves.globalHue = this.grade.tint[0]; curves.globalDensity = this.grade.tint[1]; curves.globalSaturation = this.grade.saturation;
    curves.shadowsHue = 220; curves.shadowsDensity = 25; curves.highlightsHue = 35; curves.highlightsDensity = 10;
    ip.colorCurves = curves;

    if (g.postProcessing) {
      const p = new DefaultRenderingPipeline('main', true, scene, [camera]);
      p.imageProcessingEnabled = true;
      p.samples = g.antiAliasing === 'msaa' ? 4 : 1;
      p.fxaaEnabled = g.antiAliasing === 'fxaa';
      p.bloomEnabled = g.bloom;
      p.bloomThreshold = 0.75; p.bloomWeight = 0.28; p.bloomKernel = 48; p.bloomScale = 0.5;
      p.grainEnabled = g.filmGrain; p.grain.intensity = 7; p.grain.animated = true;
      p.chromaticAberrationEnabled = g.preset === 'ultra' || g.preset === 'high';
      p.chromaticAberration.aberrationAmount = 12; p.chromaticAberration.radialIntensity = 0.8;
      p.sharpenEnabled = g.renderScale < 0.9; p.sharpen.edgeAmount = 0.25;
      this.pipeline = p;
    }
    if (g.ambientOcclusion) {
      try {
        const ssao = new SSAO2RenderingPipeline('ssao', scene, { ssaoRatio: g.preset === 'ultra' ? 0.75 : 0.5, blurRatio: 0.5 }, [camera], true);
        ssao.radius = 1.2; ssao.totalStrength = 1.1; ssao.samples = g.preset === 'ultra' ? 16 : 8; ssao.maxZ = 60;
        this.ssao = ssao;
      } catch (e) { console.warn('[gfx] SSAO unavailable', e); }
    }
    if (g.lightRays && raySource) {
      this.rays = new VolumetricLightScatteringPostProcess('rays', 1.0, camera, raySource, 60, 1, this.engine, false);
      this.rays.exposure = 0.18; this.rays.decay = 0.965; this.rays.weight = 0.5; this.rays.density = 0.9;
    }
    if (g.motionBlur) { this.motionBlur = new MotionBlurPostProcess('mb', scene, 1.0, camera); this.motionBlur.motionStrength = 0.6; this.motionBlur.motionBlurSamples = 16; }
    this.applyResolution();
    this.setupAdaptive(scene);
  }

  /** Lightning / impact flash on the exposure, respecting reduced-flashing accessibility. */
  flash(scene: Scene, strength: number, reduced: boolean): void {
    const ip = scene.imageProcessingConfiguration;
    const base = this.grade.exposure;
    const s = reduced ? Math.min(0.25, strength * 0.25) : strength;
    ip.exposure = base + s;
    clearTimeout(this.flashTimeout);
    this.flashTimeout = window.setTimeout(() => { ip.exposure = base + s * 0.3; this.flashTimeout = window.setTimeout(() => { ip.exposure = base; }, 90); }, 70);
  }

  setExposure(scene: Scene, v: number) { this.grade = { ...this.grade, exposure: v }; scene.imageProcessingConfiguration.exposure = v; }

  private setupAdaptive(scene: Scene): void {
    this.dynamicScale = 1; this.fpsSamples = [];
    if (!this.settings.adaptiveResolution) return;
    let acc = 0;
    this.adaptiveObs = scene.onAfterRenderObservable.add(() => {
      const now = performance.now();
      if (this.lastFrameTs) this.fpsSamples.push(now - this.lastFrameTs);
      this.lastFrameTs = now;
      acc += 1;
      if (acc < 90) return;
      acc = 0;
      const sorted = [...this.fpsSamples].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)] || 16;
      this.fpsSamples = [];
      const target = this.settings.fpsLimit === 30 ? 1000 / 30 : 1000 / 55;
      const prev = this.dynamicScale;
      if (median > target * 1.15) this.dynamicScale = Math.max(0.55, this.dynamicScale - 0.08);
      else if (median < target * 0.8) this.dynamicScale = Math.min(1, this.dynamicScale + 0.04);
      if (prev !== this.dynamicScale) this.applyResolution();
    });
  }

  get currentDynamicScale() { return this.dynamicScale; }

  dispose(): void {
    this.pipeline?.dispose(); this.pipeline = null;
    this.ssao?.dispose(); this.ssao = null;
    if (this.rays) { this.rays.dispose(this.rays.getCamera()); this.rays = null; }
    this.motionBlur?.dispose(); this.motionBlur = null;
    this.adaptiveObs?.remove(); this.adaptiveObs = null;
    clearTimeout(this.flashTimeout);
  }
}
