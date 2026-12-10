import audioConfig from '../config/audio.json';
import type { AudioSettings } from '../storage/Settings';

export type Bus = 'music' | 'sfx' | 'dialogue' | 'ambience' | 'ui';
export interface SoundDef { file: string; bus: Bus; loop?: boolean; volume?: number; spatial?: boolean; maxDistance?: number; maxInstances?: number; priority?: number; variations?: number; }
export type SoundKey = keyof typeof audioConfig.sounds;

const SOUNDS = audioConfig.sounds as unknown as Record<string, SoundDef>;

interface Voice { key: string; src: AudioBufferSourceNode; gain: GainNode; panner?: PannerNode; priority: number; started: number; }
export interface PlayOptions { volume?: number; position?: { x: number; y: number; z: number }; rate?: number; loop?: boolean; fadeIn?: number; detune?: number; }
export interface Handle { stop(fadeOut?: number): void; setPosition(p: { x: number; y: number; z: number }): void; setVolume(v: number, ramp?: number): void; readonly playing: boolean; }

const NULL_HANDLE: Handle = { stop() {}, setPosition() {}, setVolume() {}, playing: false };
const MAX_VOICES = 28;

/**
 * Centralized WebAudio sound system.
 * - every sound is addressed by key from src/config/audio.json (replace files there to re-skin audio)
 * - buses with independent volume/mute; spatial 3D via PannerNode with listener synced to the camera
 * - instance limits per key, global voice cap with priority stealing, music crossfades
 * - suspended while the app is hidden or an ad is showing, resumed afterwards
 * - unlocks on the first user gesture (mobile autoplay policy)
 */
export class AudioManager {
  ctx: AudioContext | null = null;
  private buses = new Map<Bus, GainNode>();
  private master!: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private voices: Voice[] = [];
  private music: { key: string; handle: Handle } | null = null;
  private ambience = new Map<string, Handle>();
  private suspendReasons = new Set<string>();
  private settings: AudioSettings | null = null;
  overrides = new Map<string, string>(); // dev asset manager: key -> object URL
  missing = new Set<string>();

  get unlocked() { return !!this.ctx && this.ctx.state === 'running'; }

  /** Must be called from a user gesture handler on mobile. Safe to call repeatedly. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10; comp.ratio.value = 4;
      this.master.connect(comp).connect(this.ctx.destination);
      for (const b of ['music', 'sfx', 'dialogue', 'ambience', 'ui'] as Bus[]) { const g = this.ctx.createGain(); g.connect(this.master); this.buses.set(b, g); }
      if (this.settings) this.applySettings(this.settings);
    }
    if (this.ctx.state === 'suspended' && this.suspendReasons.size === 0) void this.ctx.resume();
  }

  applySettings(s: AudioSettings): void {
    this.settings = s;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.master, t, 0.05);
    this.buses.get('music')!.gain.setTargetAtTime(s.muteMusic ? 0 : s.music, t, 0.05);
    this.buses.get('sfx')!.gain.setTargetAtTime(s.muteSfx ? 0 : s.sfx, t, 0.05);
    this.buses.get('ui')!.gain.setTargetAtTime(s.muteSfx ? 0 : s.sfx, t, 0.05);
    this.buses.get('dialogue')!.gain.setTargetAtTime(s.dialogue, t, 0.05);
    this.buses.get('ambience')!.gain.setTargetAtTime(s.muteSfx ? 0 : s.ambience, t, 0.05);
  }

  /** Pause all audio for a reason (e.g. 'hidden', 'ad', 'pause-menu'); resumes when no reasons remain. */
  suspend(reason: string): void { this.suspendReasons.add(reason); void this.ctx?.suspend(); }
  resume(reason: string): void {
    this.suspendReasons.delete(reason);
    if (this.suspendReasons.size === 0 && this.ctx && this.ctx.state !== 'running') void this.ctx.resume();
  }

  def(key: string): SoundDef | undefined { return SOUNDS[key]; }
  /** Register a sound at runtime (voice lines, dev previews). */
  register(key: string, def: SoundDef): void { SOUNDS[key] = def; }
  fileFor(key: string, variation = 0): string | null {
    const d = SOUNDS[key]; if (!d) return null;
    if (this.overrides.has(key)) return this.overrides.get(key)!;
    if (d.variations && d.variations > 1) return d.file.replace(/\.(\w+)$/, `-${variation}.$1`);
    return d.file;
  }

  private async loadUrl(url: string): Promise<AudioBuffer | null> {
    if (this.buffers.has(url)) return this.buffers.get(url)!;
    if (this.loading.has(url)) return this.loading.get(url)!;
    const p = (async () => {
      if (!this.ctx) return null;
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${res.status}`);
        const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
        this.buffers.set(url, buf);
        return buf;
      } catch (e) {
        if (!this.missing.has(url)) { this.missing.add(url); console.warn(`[audio] could not load ${url}`, e); }
        return null;
      } finally { this.loading.delete(url); }
    })();
    this.loading.set(url, p);
    return p;
  }

  /** Preload a list of keys (all variations). */
  async preload(keys: string[], onProgress?: (f: number) => void): Promise<void> {
    if (!this.ctx) return;
    const urls: string[] = [];
    for (const k of keys) { const d = SOUNDS[k]; if (!d) continue; if (d.variations) for (let v = 1; v <= d.variations; v++) urls.push(this.fileFor(k, v)!); else urls.push(this.fileFor(k)!); }
    let done = 0;
    await Promise.all(urls.map((u) => this.loadUrl(u).then(() => onProgress?.(++done / urls.length))));
  }

  clearCache(keep: string[] = []): void {
    const keepUrls = new Set(keep.map((k) => this.fileFor(k)).filter(Boolean));
    for (const url of [...this.buffers.keys()]) if (!keepUrls.has(url) && !url.includes('/footsteps/') && !url.includes('/interactions/')) this.buffers.delete(url);
  }

  invalidate(key: string): void { for (const u of [...this.buffers.keys()]) if (u === SOUNDS[key]?.file || u.startsWith('blob:')) this.buffers.delete(u); }

  setListener(pos: { x: number; y: number; z: number }, forward: { x: number; y: number; z: number }, up = { x: 0, y: 1, z: 0 }): void {
    if (!this.ctx) return;
    const l = this.ctx.listener; const t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setValueAtTime(pos.x, t); l.positionY.setValueAtTime(pos.y, t); l.positionZ.setValueAtTime(-pos.z, t);
      l.forwardX.setValueAtTime(forward.x, t); l.forwardY.setValueAtTime(forward.y, t); l.forwardZ.setValueAtTime(-forward.z, t);
      l.upX.setValueAtTime(up.x, t); l.upY.setValueAtTime(up.y, t); l.upZ.setValueAtTime(-up.z, t);
    } else {
      l.setPosition(pos.x, pos.y, -pos.z); l.setOrientation(forward.x, forward.y, -forward.z, up.x, up.y, -up.z);
    }
  }

  /** Fire-and-forget or controllable playback. Returns immediately; buffer loads lazily on first use. */
  play(key: string, opts: PlayOptions = {}): Handle {
    const d = SOUNDS[key];
    if (!d) { console.warn('[audio] unknown sound', key); return NULL_HANDLE; }
    if (!this.ctx) return NULL_HANDLE;
    const variation = d.variations ? 1 + Math.floor(Math.random() * d.variations) : 0;
    const url = this.fileFor(key, variation)!;
    const priority = d.priority ?? 1;
    // per-key instance cap
    const same = this.voices.filter((v) => v.key === key);
    if (d.maxInstances && same.length >= d.maxInstances) { if (!d.loop) same[0].src.stop(); else return NULL_HANDLE; }
    const state = { stopped: false, voice: null as Voice | null, pos: opts.position, vol: opts.volume ?? 1 };
    const handle: Handle = {
      stop: (fade = 0) => {
        state.stopped = true;
        const v = state.voice; if (!v || !this.ctx) return;
        const t = this.ctx.currentTime;
        v.gain.gain.cancelScheduledValues(t); v.gain.gain.setValueAtTime(v.gain.gain.value, t);
        if (fade > 0) { v.gain.gain.linearRampToValueAtTime(0, t + fade); v.src.stop(t + fade + 0.05); } else v.src.stop();
      },
      setPosition: (p) => { state.pos = p; const pn = state.voice?.panner; if (pn && this.ctx) { const t = this.ctx.currentTime; pn.positionX.setValueAtTime(p.x, t); pn.positionY.setValueAtTime(p.y, t); pn.positionZ.setValueAtTime(-p.z, t); } },
      setVolume: (v, ramp = 0.1) => { state.vol = v; const g = state.voice?.gain; if (g && this.ctx) g.gain.setTargetAtTime((d.volume ?? 1) * v, this.ctx.currentTime, ramp / 3); },
      get playing() { return !state.stopped && !!state.voice; },
    };
    const start = (buf: AudioBuffer) => {
      if (state.stopped || !this.ctx) return;
      if (this.voices.length >= MAX_VOICES) {
        const victim = [...this.voices].filter((v) => !SOUNDS[v.key]?.loop).sort((a, b) => a.priority - b.priority || a.started - b.started)[0];
        if (!victim || victim.priority > priority) return;
        victim.src.stop();
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf; src.loop = opts.loop ?? !!d.loop;
      if (opts.rate) src.playbackRate.value = opts.rate;
      if (opts.detune) src.detune.value = opts.detune;
      const gain = this.ctx.createGain();
      const target = (d.volume ?? 1) * state.vol;
      const t = this.ctx.currentTime;
      if (opts.fadeIn) { gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(target, t + opts.fadeIn); } else gain.gain.value = target;
      let panner: PannerNode | undefined;
      if (d.spatial && state.pos) {
        panner = this.ctx.createPanner();
        panner.panningModel = 'HRTF'; panner.distanceModel = 'inverse';
        panner.refDistance = 1.5; panner.maxDistance = d.maxDistance ?? 25; panner.rolloffFactor = 1.4;
        panner.positionX.value = state.pos.x; panner.positionY.value = state.pos.y; panner.positionZ.value = -state.pos.z;
        src.connect(gain).connect(panner).connect(this.buses.get(d.bus)!);
      } else src.connect(gain).connect(this.buses.get(d.bus)!);
      const voice: Voice = { key, src, gain, panner, priority, started: t };
      state.voice = voice; this.voices.push(voice);
      src.onended = () => { this.voices = this.voices.filter((v) => v !== voice); state.stopped = true; };
      src.start();
    };
    const cached = this.buffers.get(url);
    if (cached) start(cached); else void this.loadUrl(url).then((b) => b && start(b));
    return handle;
  }

  /** Crossfade to a music cue (no-op if already playing). */
  playMusic(key: string | null, fade = 2.5): void {
    if (this.music?.key === key) return;
    this.music?.handle.stop(fade);
    this.music = null;
    if (!key) return;
    this.music = { key, handle: this.play(key, { fadeIn: fade }) };
  }
  get currentMusic() { return this.music?.key ?? null; }

  /** Set the ambience bed for a location: keys not listed fade out, new keys fade in. */
  setAmbience(keys: string[], fade = 2): void {
    for (const [k, h] of this.ambience) if (!keys.includes(k)) { h.stop(fade); this.ambience.delete(k); }
    for (const k of keys) if (!this.ambience.has(k)) this.ambience.set(k, this.play(k, { fadeIn: fade, loop: true }));
  }
  ambienceVolume(key: string, v: number): void { this.ambience.get(key)?.setVolume(v, 1); }

  stopAll(fade = 0.5): void {
    this.music?.handle.stop(fade); this.music = null;
    for (const h of this.ambience.values()) h.stop(fade);
    this.ambience.clear();
    for (const v of [...this.voices]) { try { v.src.stop(this.ctx ? this.ctx.currentTime + fade : 0); } catch { /* already stopped */ } }
  }

  vibrate(ms: number | number[]): void { if (this.settings?.vibration && 'vibrate' in navigator) { try { navigator.vibrate(ms); } catch { /* ignore */ } } }
}

export const SOUND_KEYS = Object.keys(SOUNDS);
