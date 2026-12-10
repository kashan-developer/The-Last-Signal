import { GRAPHICS_PRESETS, detectDefaultPreset, type GraphicsSettings, type QualityPreset } from '../config/graphics';
import { localStore, type KeyValueStore } from './SaveManager';
import { Emitter } from '../utils/events';

export interface AudioSettings { master: number; music: number; sfx: number; dialogue: number; ambience: number; muteMusic: boolean; muteSfx: boolean; vibration: boolean; }
export interface ControlSettings { mouseSensitivity: number; touchSensitivity: number; invertY: boolean; joystickSize: number; cameraShake: boolean; headBob: boolean; gamepadSensitivity: number; showMobileControls: 'auto' | 'on' | 'off'; }
export interface AccessibilitySettings { subtitles: boolean; subtitleSize: 'small' | 'medium' | 'large' | 'xl'; highContrastIndicators: boolean; reducedMotion: boolean; reducedFlashing: boolean; puzzleHints: boolean; }
export interface PrivacySettings { adConsent: 'unknown' | 'personalized' | 'non-personalized' | 'denied'; analyticsConsent: boolean; consentAskedAt: number; }

export interface Settings { graphics: GraphicsSettings; audio: AudioSettings; controls: ControlSettings; accessibility: AccessibilitySettings; privacy: PrivacySettings; language: string; }

export function presetGraphics(p: QualityPreset): GraphicsSettings { return { preset: p, renderer: 'webgl2', showFps: false, ...GRAPHICS_PRESETS[p] }; }

export function defaultSettings(): Settings {
  return {
    graphics: presetGraphics(typeof navigator !== 'undefined' ? detectDefaultPreset() : 'medium'),
    audio: { master: 0.9, music: 0.7, sfx: 0.9, dialogue: 1, ambience: 0.8, muteMusic: false, muteSfx: false, vibration: true },
    controls: { mouseSensitivity: 1, touchSensitivity: 1, invertY: false, joystickSize: 1, cameraShake: true, headBob: true, gamepadSensitivity: 1, showMobileControls: 'auto' },
    accessibility: { subtitles: true, subtitleSize: 'medium', highContrastIndicators: false, reducedMotion: false, reducedFlashing: false, puzzleHints: true },
    privacy: { adConsent: 'unknown', analyticsConsent: false, consentAskedAt: 0 },
    language: 'en',
  };
}

const KEY = 'tls.settings';

function deepMerge<T>(base: T, over: unknown): T {
  if (typeof over !== 'object' || over === null) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over as Record<string, unknown>)) {
    const b = (base as Record<string, unknown>)[k];
    if (b === undefined) continue; // drop unknown keys
    if (typeof b === 'object' && b !== null && !Array.isArray(b)) out[k] = deepMerge(b, v);
    else if (typeof v === typeof b) out[k] = v;
  }
  return out as T;
}

type SettingsEvents = { changed: Settings };

/** Settings persist automatically on every change. */
export class SettingsStore extends Emitter<SettingsEvents> {
  value: Settings;
  constructor(private store: KeyValueStore = localStore) {
    super();
    let parsed: unknown = null;
    try { parsed = JSON.parse(store.get(KEY) ?? 'null'); } catch { parsed = null; }
    this.value = deepMerge(defaultSettings(), parsed);
  }
  update(mut: (s: Settings) => void): void {
    mut(this.value);
    this.store.set(KEY, JSON.stringify(this.value));
    this.emit('changed', this.value);
  }
  applyPreset(p: QualityPreset): void { this.update((s) => { s.graphics = { ...presetGraphics(p), renderer: s.graphics.renderer, showFps: s.graphics.showFps }; }); }
  reset(): void { this.value = defaultSettings(); this.store.set(KEY, JSON.stringify(this.value)); this.emit('changed', this.value); }
}
