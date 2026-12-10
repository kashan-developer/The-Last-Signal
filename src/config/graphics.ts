export type QualityPreset = 'low' | 'medium' | 'high' | 'ultra';

export interface GraphicsSettings {
  preset: QualityPreset | 'custom';
  renderScale: number; // 0.5 - 1.0 of device resolution (before DPR cap)
  adaptiveResolution: boolean;
  textureQuality: 'low' | 'high';
  shadowQuality: 0 | 1 | 2 | 3; // off, flashlight only, +moon 1024, +moon 2048
  vegetationDensity: number; // 0.25 - 1
  viewDistance: number; // metres
  particleQuality: number; // 0.25 - 1
  reflections: boolean;
  ambientOcclusion: boolean;
  antiAliasing: 'off' | 'fxaa' | 'msaa';
  fpsLimit: 30 | 60 | 0; // 0 = uncapped (vsync)
  postProcessing: boolean;
  bloom: boolean;
  lightRays: boolean;
  motionBlur: boolean;
  filmGrain: boolean;
  renderer: 'webgl2' | 'webgpu';
  showFps: boolean; // on-screen frame-rate counter (not part of presets)
}

export const GRAPHICS_PRESETS: Record<QualityPreset, Omit<GraphicsSettings, 'preset' | 'renderer' | 'showFps'>> = {
  low: { renderScale: 0.6, adaptiveResolution: true, textureQuality: 'low', shadowQuality: 0, vegetationDensity: 0.35, viewDistance: 70, particleQuality: 0.35, reflections: false, ambientOcclusion: false, antiAliasing: 'off', fpsLimit: 30, postProcessing: true, bloom: false, lightRays: false, motionBlur: false, filmGrain: false },
  medium: { renderScale: 0.8, adaptiveResolution: true, textureQuality: 'high', shadowQuality: 1, vegetationDensity: 0.6, viewDistance: 110, particleQuality: 0.6, reflections: false, ambientOcclusion: false, antiAliasing: 'fxaa', fpsLimit: 30, postProcessing: true, bloom: true, lightRays: false, motionBlur: false, filmGrain: true },
  high: { renderScale: 1, adaptiveResolution: true, textureQuality: 'high', shadowQuality: 2, vegetationDensity: 0.85, viewDistance: 160, particleQuality: 0.85, reflections: true, ambientOcclusion: true, antiAliasing: 'fxaa', fpsLimit: 60, postProcessing: true, bloom: true, lightRays: false, motionBlur: false, filmGrain: true },
  ultra: { renderScale: 1, adaptiveResolution: false, textureQuality: 'high', shadowQuality: 3, vegetationDensity: 1, viewDistance: 220, particleQuality: 1, reflections: true, ambientOcclusion: true, antiAliasing: 'msaa', fpsLimit: 0, postProcessing: true, bloom: true, lightRays: true, motionBlur: false, filmGrain: true },
};

/** Pick a starting preset from coarse device signals. */
export function detectDefaultPreset(): QualityPreset {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const mem = nav.deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (mobile) return mem >= 8 && cores >= 8 ? 'medium' : 'low';
  if (mem >= 8 && cores >= 8) return 'high';
  return 'medium';
}
