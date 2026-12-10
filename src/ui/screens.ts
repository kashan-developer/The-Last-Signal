import type { Game } from '../engine/Game';
import { h, wait } from '../utils/dom';
import { icon } from './icons';
import { BRANDING } from '../config/branding';
import { DIFFICULTIES, type Difficulty } from '../config/game';
import { CHAPTERS } from '../story/missions';
import { ITEMS } from '../config/items';
import { EVIDENCE, evidenceById, KEY_EVIDENCE_COUNT, type EvidenceCategory } from '../config/evidence';
import { SPEAKERS } from '../story/dialogue';
import type { EndingDef } from '../story/endings';
import { ENDINGS } from '../story/endings';
import type { RewardPlacement } from '../config/ads';
import type { QualityPreset } from '../config/graphics';
import { countEvidence } from '../missions/conditions';
import { isDev, isNative } from '../utils/platform';

type Panel = { el: HTMLElement; body: HTMLElement; foot: HTMLElement };

/** Every menu and modal screen in the game. All buttons perform real actions. */
export class Screens {
  fps: ((v: number) => void) | null = null;
  constructor(private g: Game) {
    // Frame-rate counter: Settings → Graphics → "Show FPS counter" (works in release builds, for device testing).
    const f = h('div', { class: 'fps' }); g.ui.root.append(f); let acc = 0;
    this.fps = (v) => {
      if (++acc % 20 !== 0) return;
      const on = g.settings.value.graphics.showFps; f.style.display = on ? '' : 'none';
      if (on) f.textContent = `${v.toFixed(0)} fps · scale ${g.gfx.currentDynamicScale.toFixed(2)}`;
    };
  }

  private panel(id: string, title: string, kicker = '', opts: { wide?: boolean; onClose?: () => void; closable?: boolean; transparent?: boolean } = {}): Panel {
    const body = h('div', { class: 'panel-body' });
    const foot = h('div', { class: 'panel-foot' });
    const close = opts.closable !== false ? h('button', { class: 'close-x', 'aria-label': 'Close', onclick: () => this.g.ui.close(id) }, '✕') : null;
    const el = h('div', { class: `screen ${opts.transparent ? 'transparent' : ''}` }, h('div', { class: 'panel', style: opts.wide ? 'width:min(1100px,96vw)' : '' },
      h('div', { class: 'panel-head' }, h('div', { style: 'flex:1' }, kicker ? h('div', { class: 'kicker' }, kicker) : null, h('h2', {}, title)), close), body, foot));
    this.g.ui.push(id, el, opts.onClose);
    return { el, body, foot };
  }

  // ====================== splash & main menu ======================
  async splash(): Promise<void> {
    const el = h('div', { class: 'splash' }, h('img', { class: 'logo', src: BRANDING.logo, alt: BRANDING.title }), h('div', { class: 'studio' }, BRANDING.studio), h('div', { class: 'tap' }, 'Tap or press any key'));
    this.g.ui.root.append(el);
    await Promise.race([wait(5200), new Promise<void>((r) => { const f = () => { window.removeEventListener('pointerdown', f); window.removeEventListener('keydown', f); r(); }; setTimeout(() => { window.addEventListener('pointerdown', f); window.addEventListener('keydown', f); }, 600); })]);
    this.g.audio.unlock();
    el.style.opacity = '0'; await wait(900); el.remove();
  }

  mainMenu(): void {
    const g = this.g; const p = g.state.profile;
    const hasRun = g.state.hasRun && !g.state.run.flags.ending_complete;
    const item = (label: string, sub: string | null, fn: () => void, disabled = false) => h('button', { class: 'menu-item', disabled, onclick: fn }, label, sub ? h('small', {}, sub) : null);
    const menu = h('div', { class: 'main-menu' }, h('div', { class: 'col' },
      h('div', { class: 'title-block' }, h('h1', { class: 'game-title', html: 'THE LAST <span class="sig">SIGNAL</span>' }), h('div', { class: 'tagline' }, BRANDING.tagline)),
      h('div', { class: 'menu-list' },
        hasRun ? item('Continue', `Chapter ${g.state.run.chapter} — ${CHAPTERS[g.state.run.chapter - 1].title} · ${DIFFICULTIES[g.state.run.difficulty].label}`, () => void g.continueGame()) : null,
        item('New Game', null, () => this.newGame()),
        item('Chapter Select', `${p.chaptersUnlocked} of 5 unlocked`, () => this.chapterSelect()),
        item('Settings', null, () => this.settings()),
        item('Achievements', `${Object.values(p.achievements).filter((a) => a.unlocked).length} unlocked`, () => this.achievementsScreen()),
        item('Statistics', null, () => this.statistics()),
        item('Premium', null, () => this.premium()),
        item('Credits', null, () => void this.credits(false)),
      ),
      h('div', { class: 'menu-footer' },
        h('a', { onclick: () => this.privacy() }, 'Privacy'), h('a', { onclick: () => this.controls() }, 'Controls'),
        h('a', { href: BRANDING.links.support, target: '_blank', rel: 'noopener' }, 'Support'), h('span', {}, `v${BRANDING.version}`))));
    g.ui.push('main', menu);
    if (g.settings.value.privacy.consentAskedAt === 0) setTimeout(() => { if (g.settings.value.privacy.consentAskedAt === 0 && g.mode === 'menu' && !g.ui.isOpen('consent')) this.firstRunConsent(); }, 600); // re-check: answered meanwhile → don't show
  }

  /** First-run privacy notice: explains ads/analytics; native builds then show Google's UMP form. */
  private firstRunConsent(): void {
    const s = this.g.settings;
    const { body, foot } = this.panel('consent', 'Before you begin', 'Privacy', { closable: false, transparent: true });
    body.append(h('p', { style: 'line-height:1.65;max-width:620px;margin-top:0' }, 'The Last Signal is fully playable offline with no account. Optional rewarded ads (and occasional ads between chapters) support development. On Android, Google may ask for your advertising consent where required by law.'),
      h('p', { class: 'muted', style: 'line-height:1.6' }, 'Anonymous gameplay statistics (which chapters people finish) help us improve the game. They are off unless you allow them. You can change both at any time in Settings → Privacy.'));
    const finish = async (analytics: boolean) => {
      s.update((v) => { v.privacy.analyticsConsent = analytics; v.privacy.consentAskedAt = Date.now(); });
      this.g.ui.close('consent');
      await this.g.ads.init();
      s.update((v) => { v.privacy.adConsent = this.g.ads.consent.canRequestAds ? 'personalized' : 'denied'; });
    };
    foot.append(h('button', { class: 'btn ghost', onclick: () => void finish(false) }, 'Continue without statistics'), h('button', { class: 'btn', onclick: () => void finish(true) }, 'Allow anonymous statistics'));
  }

  newGame(chapter = 1): void {
    const { body, foot } = this.panel('newgame', chapter === 1 ? 'New Game' : `Chapter ${chapter}`, 'Select difficulty');
    let sel: Difficulty = 'normal';
    const cards = (Object.keys(DIFFICULTIES) as Difficulty[]).map((d) => h('button', { class: `card ${d === sel ? 'selected' : ''}`, 'data-diff': d, onclick: (e: Event) => { sel = d; body.querySelectorAll('.card').forEach((c) => c.classList.remove('selected')); (e.currentTarget as HTMLElement).classList.add('selected'); } }, h('h3', {}, DIFFICULTIES[d].label), h('p', {}, DIFFICULTIES[d].description)));
    body.append(h('div', { class: 'grid cols-3' }, ...cards));
    if (this.g.state.hasRun && chapter === 1) body.append(h('p', { class: 'muted', style: 'font-size:13px' }, 'Starting a new game replaces your current story save. Achievements, endings and unlocked chapters are kept.'));
    foot.append(h('button', { class: 'btn ghost', onclick: () => this.g.ui.close('newgame') }, 'Back'), h('button', { class: 'btn', 'data-testid': 'start-game', onclick: async () => {
      if (this.g.state.hasRun && chapter === 1 && !this.g.state.run.flags.ending_complete && !(await this.g.ui.confirm('Replace save?', 'Your current story progress will be overwritten.', 'Start new game', 'Cancel', true))) return;
      void this.g.newGame(sel, chapter);
    } }, 'Begin'));
  }

  chapterSelect(): void {
    const p = this.g.state.profile;
    const { body, foot } = this.panel('chapters', 'Chapter Select', 'Replay', { wide: true });
    body.append(h('div', { class: 'grid cols-3' }, ...CHAPTERS.map((c) => {
      const locked = c.n > p.chaptersUnlocked;
      return h('button', { class: `card chapter-card ${locked ? 'locked' : ''}`, disabled: locked, onclick: () => { this.g.ui.close('chapters'); this.newGame(c.n); } },
        h('div', { class: 'num' }, String(c.n)), h('div', { class: 'kicker' }, c.subtitle), h('h3', {}, locked ? 'Locked' : c.title), h('p', {}, locked ? 'Complete the previous chapter to unlock.' : c.synopsis),
        p.chaptersCompleted.includes(c.n) ? h('p', { style: 'color:var(--ok);margin-top:6px' }, '✓ Completed') : null);
    })));
    body.append(h('h3', { class: 'kicker', style: 'margin-top:22px' }, 'Endings'), h('div', { class: 'grid cols-3' }, ...Object.values(ENDINGS).map((e) => {
      const got = p.endingsUnlocked.includes(e.id);
      return h('button', { class: `card ${got ? '' : 'locked'}`, disabled: !got, onclick: () => void this.replayEnding(e) }, h('div', { class: 'kicker' }, `Ending ${e.letter}`), h('h3', {}, got ? e.title : '???'), h('p', {}, got ? 'Replay ending' : 'Not yet discovered'));
    })));
    foot.append(h('button', { class: 'btn ghost', onclick: () => this.g.ui.close('chapters') }, 'Back'));
  }

  private async replayEnding(e: EndingDef): Promise<void> {
    this.g.ui.close('chapters'); this.g.ui.close('main');
    const fake = this.g.state.hasRun ? this.g.state.run : ({ flags: { ward_released: true, tomas_freed: true, lena_trusted: true, data_preserved: true } } as never);
    this.g.audio.playMusic(e.music, 2);
    await this.ending(e, e.slides(fake));
    this.g.audio.playMusic('music_menu', 2);
    this.mainMenu();
  }

  // ====================== settings ======================
  settings(): void {
    const s = this.g.settings;
    const { el, body, foot } = this.panel('settings', 'Settings', 'Options', { wide: true });
    const tabs = ['Graphics', 'Audio', 'Controls', 'Accessibility', 'Privacy'];
    let active = 'Graphics';
    const tabBar = h('div', { class: 'tabs' });
    el.querySelector('.panel-head')!.after(tabBar);
    const render = () => {
      tabBar.innerHTML = '';
      tabs.forEach((t) => tabBar.append(h('button', { class: `tab ${t === active ? 'active' : ''}`, onclick: () => { active = t; render(); } }, t)));
      body.innerHTML = '';
      const v = s.value;
      const row = (label: string, ctl: HTMLElement, desc?: string) => h('div', { class: 'setting' }, h('div', {}, h('label', {}, label), desc ? h('div', { class: 'desc' }, desc) : null), h('div', { class: 'ctl' }, ctl));
      const toggle = (get: () => boolean, set: (b: boolean) => void) => { const b = h('button', { class: `toggle ${get() ? 'on' : ''}`, role: 'switch', 'aria-checked': String(get()), onclick: () => { s.update(() => set(!get())); render(); } }); return b; };
      const slider = (get: () => number, set: (n: number) => void, min = 0, max = 1, step = 0.05, fmt = (n: number) => `${Math.round(n * 100)}%`) => {
        const val = h('span', { class: 'val' }, fmt(get()));
        const i = h('input', { type: 'range', min, max, step, value: get() }) as HTMLInputElement;
        i.addEventListener('input', () => { val.textContent = fmt(Number(i.value)); });
        i.addEventListener('change', () => s.update(() => set(Number(i.value))));
        return h('div', { style: 'display:flex;align-items:center;gap:10px' }, i, val);
      };
      const seg = <T extends string | number>(opts: T[], get: () => T, set: (x: T) => void, labels?: string[]) => h('div', { class: 'seg' }, ...opts.map((o, i) => h('button', { class: get() === o ? 'on' : '', onclick: () => { s.update(() => set(o)); render(); } }, labels?.[i] ?? String(o))));
      const custom = () => { v.graphics.preset = 'custom'; };
      if (active === 'Graphics') {
        body.append(
          row('Quality preset', seg<QualityPreset | 'custom'>(['low', 'medium', 'high', 'ultra'], () => v.graphics.preset, (p) => { if (p !== 'custom') s.applyPreset(p); })),
          row('Rendering resolution', slider(() => v.graphics.renderScale, (n) => { v.graphics.renderScale = n; custom(); }, 0.5, 1, 0.05)),
          row('Adaptive resolution', toggle(() => v.graphics.adaptiveResolution, (b) => { v.graphics.adaptiveResolution = b; custom(); }), 'Lowers resolution automatically to keep the frame rate stable.'),
          row('Texture quality', seg(['low', 'high'], () => v.graphics.textureQuality, (x) => { v.graphics.textureQuality = x as 'low' | 'high'; custom(); }), 'Applies on next chapter load.'),
          row('Shadow quality', seg([0, 1, 2, 3], () => v.graphics.shadowQuality, (x) => { v.graphics.shadowQuality = x as 0; custom(); }, ['Off', 'Flashlight', 'Medium', 'High']), 'Applies on next chapter load.'),
          row('Vegetation density', slider(() => v.graphics.vegetationDensity, (n) => { v.graphics.vegetationDensity = n; custom(); }, 0.25, 1, 0.05), 'Applies on next chapter load.'),
          row('View distance', slider(() => v.graphics.viewDistance, (n) => { v.graphics.viewDistance = n; custom(); }, 60, 240, 10, (n) => `${n} m`)),
          row('Particle quality', slider(() => v.graphics.particleQuality, (n) => { v.graphics.particleQuality = n; custom(); }, 0.25, 1, 0.05)),
          row('Reflections', toggle(() => v.graphics.reflections, (b) => { v.graphics.reflections = b; custom(); })),
          row('Ambient occlusion', toggle(() => v.graphics.ambientOcclusion, (b) => { v.graphics.ambientOcclusion = b; custom(); })),
          row('Anti-aliasing', seg(['off', 'fxaa', 'msaa'], () => v.graphics.antiAliasing, (x) => { v.graphics.antiAliasing = x as 'off'; custom(); }, ['Off', 'FXAA', 'MSAA 4×'])),
          row('Frame rate limit', seg([30, 60, 0], () => v.graphics.fpsLimit, (x) => { v.graphics.fpsLimit = x as 30; custom(); }, ['30', '60', 'Unlimited']), '30 FPS saves battery on phones.'),
          row('Show FPS counter', toggle(() => v.graphics.showFps, (b) => { v.graphics.showFps = b; }), 'For checking performance on your device.'),
          row('Post-processing', toggle(() => v.graphics.postProcessing, (b) => { v.graphics.postProcessing = b; custom(); })),
          row('Bloom', toggle(() => v.graphics.bloom, (b) => { v.graphics.bloom = b; custom(); })),
          row('Light rays', toggle(() => v.graphics.lightRays, (b) => { v.graphics.lightRays = b; custom(); })),
          row('Cinematic motion blur', toggle(() => v.graphics.motionBlur, (b) => { v.graphics.motionBlur = b; custom(); }), 'Optional. Off by default for comfort.'),
          row('Film grain', toggle(() => v.graphics.filmGrain, (b) => { v.graphics.filmGrain = b; custom(); })),
          row('Renderer', seg(['webgl2', 'webgpu'], () => v.graphics.renderer, (x) => { v.graphics.renderer = x as 'webgl2'; }, ['WebGL 2', 'WebGPU (experimental)']), 'Restart required. Falls back to WebGL 2 if unsupported.'),
        );
      } else if (active === 'Audio') {
        body.append(
          row('Master volume', slider(() => v.audio.master, (n) => { v.audio.master = n; })),
          row('Music', slider(() => v.audio.music, (n) => { v.audio.music = n; })),
          row('Sound effects', slider(() => v.audio.sfx, (n) => { v.audio.sfx = n; })),
          row('Dialogue', slider(() => v.audio.dialogue, (n) => { v.audio.dialogue = n; })),
          row('Environment', slider(() => v.audio.ambience, (n) => { v.audio.ambience = n; })),
          row('Mute music', toggle(() => v.audio.muteMusic, (b) => { v.audio.muteMusic = b; })),
          row('Mute sound effects', toggle(() => v.audio.muteSfx, (b) => { v.audio.muteSfx = b; })),
          row('Vibration', toggle(() => v.audio.vibration, (b) => { v.audio.vibration = b; }), 'Haptic feedback on supported phones.'),
        );
      } else if (active === 'Controls') {
        body.append(
          row('Mouse sensitivity', slider(() => v.controls.mouseSensitivity, (n) => { v.controls.mouseSensitivity = n; }, 0.2, 3, 0.05, (n) => n.toFixed(2))),
          row('Touch sensitivity', slider(() => v.controls.touchSensitivity, (n) => { v.controls.touchSensitivity = n; }, 0.2, 3, 0.05, (n) => n.toFixed(2))),
          row('Controller sensitivity', slider(() => v.controls.gamepadSensitivity, (n) => { v.controls.gamepadSensitivity = n; }, 0.2, 3, 0.05, (n) => n.toFixed(2))),
          row('Invert camera Y', toggle(() => v.controls.invertY, (b) => { v.controls.invertY = b; })),
          row('Joystick size', slider(() => v.controls.joystickSize, (n) => { v.controls.joystickSize = n; }, 0.7, 1.5, 0.05, (n) => `${Math.round(n * 100)}%`)),
          row('On-screen controls', seg(['auto', 'on', 'off'], () => v.controls.showMobileControls, (x) => { v.controls.showMobileControls = x as 'auto'; })),
          row('Camera shake', toggle(() => v.controls.cameraShake, (b) => { v.controls.cameraShake = b; })),
          row('Head movement', toggle(() => v.controls.headBob, (b) => { v.controls.headBob = b; }), 'Walking head bob.'),
          h('div', { style: 'margin-top:14px' }, h('button', { class: 'btn ghost small', onclick: () => this.controls() }, 'View control layout')),
        );
      } else if (active === 'Accessibility') {
        body.append(
          row('Subtitles', toggle(() => v.accessibility.subtitles, (b) => { v.accessibility.subtitles = b; })),
          row('Subtitle size', seg(['small', 'medium', 'large', 'xl'], () => v.accessibility.subtitleSize, (x) => { v.accessibility.subtitleSize = x as 'small'; }, ['S', 'M', 'L', 'XL'])),
          row('High-contrast interaction indicators', toggle(() => v.accessibility.highContrastIndicators, (b) => { v.accessibility.highContrastIndicators = b; })),
          row('Reduced motion', toggle(() => v.accessibility.reducedMotion, (b) => { v.accessibility.reducedMotion = b; }), 'Disables head bob, camera shake and UI animation.'),
          row('Reduced flashing', toggle(() => v.accessibility.reducedFlashing, (b) => { v.accessibility.reducedFlashing = b; }), 'Softens lightning flashes and strobing lights.'),
          row('Puzzle hints', toggle(() => v.accessibility.puzzleHints, (b) => { v.accessibility.puzzleHints = b; })),
          h('p', { class: 'muted', style: 'font-size:13px' }, 'Difficulty can be changed by starting a chapter from Chapter Select.'),
        );
      } else if (active === 'Privacy') this.privacyBody(body, render);
    };
    render();
    foot.append(
      h('button', { class: 'btn ghost', onclick: async () => { if (await this.g.ui.confirm('Reset settings?', 'All options return to their defaults.', 'Reset')) { s.reset(); render(); } } }, 'Reset settings'),
      h('button', { class: 'btn danger', onclick: async () => { if (await this.g.ui.confirm('Reset ALL progress?', 'This deletes your story save, unlocked chapters, endings, achievements and statistics. This cannot be undone.', 'Delete everything', 'Cancel', true)) { this.g.state.data = this.g.saves.resetAll(); this.g.ui.closeAll(); this.mainMenu(); this.g.ui.toast('Progress reset', 'A fresh profile was created.', 'note'); } } }, 'Reset progress'),
      h('button', { class: 'btn', onclick: () => this.g.ui.close('settings') }, 'Done'));
  }

  private privacyBody(body: HTMLElement, rerender: () => void): void {
    const s = this.g.settings; const v = s.value;
    body.append(
      h('p', { style: 'line-height:1.6;margin-top:0' }, 'The game stores your progress and settings only on this device. No account is needed.'),
      h('div', { class: 'setting' }, h('div', {}, h('label', {}, 'Anonymous statistics'), h('div', { class: 'desc' }, 'Chapter completions and crashes only. Off by default.')), h('div', { class: 'ctl' }, h('button', { class: `toggle ${v.privacy.analyticsConsent ? 'on' : ''}`, onclick: () => { s.update((x) => { x.privacy.analyticsConsent = !x.privacy.analyticsConsent; }); rerender(); } }))),
      h('div', { class: 'setting' }, h('div', {}, h('label', {}, 'Advertising consent'), h('div', { class: 'desc' }, isNative() ? `Status: ${this.g.ads.consent.status}. Opens Google\'s privacy options form.` : 'Managed by Google\'s consent form in the Android app.')), h('div', { class: 'ctl' }, h('button', { class: 'btn small ghost', disabled: !isNative() && !isDev, onclick: () => void this.g.ads.showPrivacyOptions().catch((e) => this.g.ui.toast('Privacy', String(e), 'note')) }, 'Manage'))),
      h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;margin-top:16px' },
        h('a', { class: 'btn ghost small', href: BRANDING.links.privacy, target: '_blank', rel: 'noopener' }, 'Privacy policy'),
        h('a', { class: 'btn ghost small', href: BRANDING.links.terms, target: '_blank', rel: 'noopener' }, 'Terms of service'),
        h('a', { class: 'btn ghost small', href: BRANDING.links.dataDeletion, target: '_blank', rel: 'noopener' }, 'Data deletion'),
        h('a', { class: 'btn ghost small', href: BRANDING.links.support, target: '_blank', rel: 'noopener' }, 'Contact & support')),
    );
  }

  privacy(): void { const { body, foot } = this.panel('privacy', 'Privacy Options', 'Your data'); const r = () => { body.innerHTML = ''; this.privacyBody(body, r); }; r(); foot.append(h('button', { class: 'btn', onclick: () => this.g.ui.close('privacy') }, 'Done')); }

  controls(): void {
    const { body, foot } = this.panel('controls', 'Controls', 'Reference', { wide: true });
    const rows: [string, string][] = [['W A S D', 'Move'], ['Mouse', 'Look'], ['Shift', 'Sprint'], ['Space', 'Jump'], ['C', 'Crouch'], ['E', 'Interact / advance dialogue'], ['F', 'Flashlight'], ['R', 'Replace flashlight battery'], ['H', 'Use medical supplies'], ['I', 'Inventory'], ['J', 'Evidence journal'], ['Tab / O', 'Objectives'], ['Esc', 'Pause'], ['Enter', 'Skip cinematic'], ['1 – 3', 'Pick a dialogue choice']];
    const pad: [string, string][] = [['Left stick', 'Move'], ['Right stick', 'Look'], ['A', 'Jump'], ['B', 'Crouch'], ['X', 'Interact'], ['Y', 'Flashlight'], ['LB / L3', 'Sprint'], ['RB', 'Inventory'], ['Back', 'Journal'], ['Start', 'Pause'], ['D-pad ↑ / ↓', 'Battery / Medkit']];
    const touch: [string, string][] = [['Left side', 'Virtual joystick (push to edge to sprint)'], ['Right side', 'Drag to look'], ['Hand button', 'Interact'], ['Light button', 'Flashlight'], ['Arrows', 'Jump / crouch'], ['Top right', 'Inventory, journal, pause']];
    const table = (title: string, r: [string, string][]) => h('div', {}, h('div', { class: 'kicker', style: 'margin-bottom:8px' }, title), ...r.map(([k, a]) => h('div', { class: 'stat' }, h('span', {}, a), h('span', { class: 'key' }, k))));
    body.append(h('div', { class: 'grid cols-3' }, table('Keyboard & mouse', rows), table('Controller', pad), table('Touch', touch)));
    foot.append(h('button', { class: 'btn', onclick: () => this.g.ui.close('controls') }, 'Close'));
  }

  // ====================== in-game ======================
  pause(): void {
    const g = this.g; const run = g.state.run;
    const { body, foot } = this.panel('pause', 'Paused', `Chapter ${run.chapter} · ${CHAPTERS[run.chapter - 1].title}`, { onClose: () => g.resume() });
    const btn = (label: string, fn: () => void, cls = 'btn ghost') => h('button', { class: cls, style: 'width:100%', onclick: fn }, label);
    body.append(h('div', { style: 'display:flex;flex-direction:column;gap:8px;min-width:min(380px,80vw)' },
      btn('Resume', () => g.ui.close('pause'), 'btn'),
      btn('Objectives', () => this.objectives()), btn('Inventory', () => this.inventory()), btn('Evidence Journal', () => this.journal()),
      btn('Settings', () => this.settings()), btn('Controls', () => this.controls()),
      btn('Restart from checkpoint', async () => { if (await g.ui.confirm('Restart from checkpoint?', 'You will return to your last checkpoint.', 'Restart')) { g.ui.closeAll(); g.mode = 'playing'; g.audio.resume('pause'); await g.ui.fade(true, 400); await g.respawn(false); } }),
      btn('Quit to main menu', async () => { if (await g.ui.confirm('Quit to menu?', 'Your progress is saved at the last checkpoint.', 'Quit')) { g.audio.resume('pause'); void g.toMenu(); } }),
    ));
    foot.remove();
  }

  objectives(): void {
    const g = this.g;
    const { body, foot } = this.panel('objectives', 'Objectives', `Chapter ${g.missions.chapter}`, { onClose: () => g.setGameplayPaused(false, 'menu') });
    g.setGameplayPaused(true, 'menu');
    for (const m of g.missions.missions) {
      const done = g.state.is(`mission:${m.id}`);
      const cur = g.missions.current?.id === m.id;
      if (!done && !cur) { body.append(h('div', { class: 'stat muted' }, h('span', {}, '— Unknown objective —'))); continue; }
      body.append(h('div', { style: 'margin-bottom:10px' }, h('div', { style: `font-weight:600;${done ? 'color:var(--muted)' : ''}` }, `${done ? '✓ ' : '◆ '}${m.title}`),
        cur ? h('ul', { style: 'margin:6px 0 0 4px;padding-left:18px;font-size:14px;line-height:1.6' }, ...g.missions.view(m).map((o) => h('li', { style: o.done ? 'color:var(--muted);text-decoration:line-through' : '' }, `${o.optional ? '(Optional) ' : ''}${o.text}${o.progress ? ` (${o.progress})` : ''}`))) : null));
    }
    const hint = g.missions.currentHint();
    if (hint && g.settings.value.accessibility.puzzleHints) {
      const box = h('div', { class: 'hint-box', style: 'display:none' }, hint);
      body.append(box);
      foot.append(h('button', { class: 'btn ghost', html: `${icon('hint')} Show hint`, onclick: async () => { if (await g.requestHint()) box.style.display = ''; } }));
    }
    foot.append(h('button', { class: 'btn', onclick: () => g.ui.close('objectives') }, 'Close'));
  }

  inventory(): void {
    const g = this.g; const run = g.state.run;
    const { body, foot } = this.panel('inventory', 'Inventory', `Health ${Math.round(run.health)} · Battery ${Math.round(run.battery * 100)}%`, { wide: true, onClose: () => g.setGameplayPaused(false, 'menu') });
    g.setGameplayPaused(true, 'menu');
    const grid = h('div', { class: 'inv-grid' });
    const inspect = h('div', { class: 'inspect' }, h('p', { class: 'muted' }, 'Select an item to inspect it.'));
    const render = () => {
      grid.innerHTML = '';
      const entries = Object.entries(run.inventory).filter(([, n]) => n > 0);
      if (!entries.length) grid.append(h('p', { class: 'muted' }, 'Empty.'));
      for (const [id, n] of entries) {
        const def = ITEMS[id]; if (!def) continue;
        grid.append(h('button', { class: 'slot', html: `${icon(def.icon)}<span>${def.name}</span>${def.stackable ? `<span class="count">×${n}</span>` : ''}`, onclick: (e: Event) => {
          grid.querySelectorAll('.slot').forEach((s) => s.classList.remove('selected')); (e.currentTarget as HTMLElement).classList.add('selected');
          inspect.innerHTML = '';
          inspect.append(h('div', { html: icon(def.icon, 'big') }), h('h3', {}, def.name), h('div', { class: 'kicker' }, def.kind), h('p', {}, def.description));
          if (def.usable) inspect.append(h('button', { class: 'btn small', onclick: () => { if (g.useItem(id)) { render(); inspect.innerHTML = ''; } } }, 'Use'));
          if (id === 'radio' && g.chapter?.radioAction) inspect.append(h('button', { class: 'btn small', onclick: () => { g.ui.close('inventory'); void g.chapter!.radioAction!(g.world!); } }, 'Use radio'));
        } }));
      }
    };
    render();
    body.append(h('div', { class: 'inv-layout' }, grid, inspect));
    if (g.ads.canOfferReward()) foot.append(this.rewardButton('extraBattery', '+1 Battery'), this.rewardButton('medicalSupply', '+1 Medkit'));
    foot.append(h('button', { class: 'btn', onclick: () => g.ui.close('inventory') }, 'Close'));
  }

  journal(): void {
    const g = this.g; const run = g.state.run;
    const { body, foot } = this.panel('journal', 'Evidence Journal', `${run.evidence.length} of ${EVIDENCE.length} found · ${countEvidence(run, true)} of ${KEY_EVIDENCE_COUNT} key evidence`, { wide: true, onClose: () => g.setGameplayPaused(false, 'menu') });
    g.setGameplayPaused(true, 'menu');
    const cats: (EvidenceCategory | 'all' | 'history' | 'progress')[] = ['all', 'clue', 'diary', 'radio', 'recording', 'document', 'survivor', 'history', 'progress'];
    const catNames: Record<string, string> = { all: 'All', clue: 'Clues', diary: 'Diaries', radio: 'Radio', recording: 'Recordings', document: 'Project Echo', survivor: 'Survivors', history: 'Dialogue', progress: 'Investigation' };
    let cat: string = 'all';
    const tabs = h('div', { class: 'tabs', style: 'padding:0;margin-bottom:12px' });
    const list = h('div', { class: 'journal-list' });
    const view = h('div', {});
    const render = () => {
      tabs.innerHTML = ''; cats.forEach((c) => tabs.append(h('button', { class: `tab ${c === cat ? 'active' : ''}`, onclick: () => { cat = c; render(); } }, catNames[c])));
      list.innerHTML = ''; view.innerHTML = '';
      if (cat === 'history') { list.append(...run.dialogueHistory.slice(-80).reverse().map((l) => h('div', { style: 'padding:6px 0;border-bottom:1px solid rgba(255,255,255,.05);font-size:13.5px' }, h('b', { style: `color:${SPEAKERS[l.speaker]?.color ?? '#ddd'}` }, `${SPEAKERS[l.speaker]?.name || 'Narration'}: `), l.text))); return; }
      if (cat === 'progress') {
        const chapters = CHAPTERS.map((c) => h('div', { class: 'stat' }, h('span', {}, `${c.n}. ${c.title}`), h('b', {}, g.state.profile.chaptersCompleted.includes(c.n) ? 'Complete' : c.n === run.chapter ? 'In progress' : '—')));
        const decisions = Object.entries(run.decisions).map(([k, v]) => h('div', { class: 'stat' }, h('span', {}, k === 'lena' ? 'Dr. Moreau' : k), h('b', {}, v)));
        const survivorsKnown = [run.flags.tomas_freed ? 'Tomas Reyes — freed from the pump room' : run.flags.c3_tomas_contact ? 'Tomas Reyes — trapped in the pump room' : null, run.flags.c4_lena_found ? `Dr. Lena Moreau — ${run.flags.lena_trusted ? 'released, helping evacuate' : 'sealed in observation'}` : null, run.flags.c4_ward_seen ? `Sleep Ward B — 41 villagers, ${run.flags.ward_released ? 'release sequence engaged' : 'still sealed'}` : null].filter(Boolean) as string[];
        list.append(h('div', { class: 'kicker' }, 'Chapters'), ...chapters, h('div', { class: 'kicker', style: 'margin-top:14px' }, 'Survivors'), ...(survivorsKnown.length ? survivorsKnown.map((s) => h('div', { class: 'stat' }, h('span', {}, s))) : [h('p', { class: 'muted' }, 'No survivors located yet.')]), h('div', { class: 'kicker', style: 'margin-top:14px' }, 'Decisions'), ...(decisions.length ? decisions : [h('p', { class: 'muted' }, 'None yet.')]), h('div', { class: 'stat' }, h('span', {}, 'Key evidence (Truth ending needs 11)'), h('b', {}, `${countEvidence(run, true)} / ${KEY_EVIDENCE_COUNT}`)));
        return;
      }
      const items = run.evidence.map((id) => evidenceById(id)!).filter((e) => e && (cat === 'all' || e.category === cat));
      if (!items.length) list.append(h('p', { class: 'muted' }, 'Nothing here yet.'));
      items.forEach((e) => list.append(h('button', { class: 'journal-entry', onclick: (ev: Event) => { list.querySelectorAll('.journal-entry').forEach((x) => x.classList.remove('selected')); (ev.currentTarget as HTMLElement).classList.add('selected'); view.innerHTML = ''; view.append(h('div', { class: 'kicker' }, `${e.category} · chapter ${e.chapter}`), h('h3', { style: 'font-family:var(--font-title)' }, e.title), h('div', { class: 'document' }, e.text)); } }, h('span', { class: 'cat' }, e.category), e.title, e.key ? h('span', { class: 'key-ev' }, 'KEY') : null)));
    };
    render();
    body.append(tabs, h('div', { class: 'inv-layout' }, list, view));
    foot.append(h('button', { class: 'btn', onclick: () => g.ui.close('journal') }, 'Close'));
  }

  readDocument(id: string): Promise<void> {
    const e = evidenceById(id)!;
    return new Promise((res) => {
      this.g.setGameplayPaused(true, 'doc');
      const { body, foot } = this.panel('document', e.title, `${e.category} — added to journal`, { onClose: () => { this.g.setGameplayPaused(false, 'doc'); res(); } });
      body.append(h('div', { class: 'document', style: 'max-width:680px' }, e.text));
      foot.append(h('button', { class: 'btn', onclick: () => this.g.ui.close('document') }, 'Close'));
    });
  }

  // ====================== rewards ======================
  rewardButton(placement: RewardPlacement, label: string, after?: () => void): HTMLElement {
    return h('button', { class: 'btn ghost', html: `${icon('ad')} ${label}<span class="ad-badge">AD</span>`, onclick: async (e: Event) => { (e.currentTarget as HTMLButtonElement).disabled = true; await this.g.watchRewarded(placement); after?.(); } });
  }

  /** Non-blocking toast-style offer (low battery / low health). Never auto-plays an ad. */
  offerReward(placement: RewardPlacement): void {
    if (!this.g.ads.canOfferReward()) return;
    const text = placement === 'extraBattery' ? 'Battery low. Open the inventory for an optional ad-supported spare battery.' : 'Health low. An optional ad-supported medkit is available in the inventory.';
    this.g.ui.toast('Optional', text, 'ad');
  }

  // ====================== end states ======================
  gameOver(reason: string): void {
    const g = this.g;
    const { body, foot } = this.panel('gameover', 'You did not make it', 'Game over', { closable: false });
    const why: Record<string, string> = { electric: 'The live cables were too close.', gas: 'The ionised gas burned your lungs.', fall: 'The fall was too far.', lightning: 'Lightning found the metal before you did.', cold: 'The storm took its toll.' };
    body.append(h('p', { style: 'line-height:1.6' }, why[reason] ?? 'Your strength gave out.'), h('p', { class: 'muted' }, 'Return to the last checkpoint and try again. Your discoveries are kept.'));
    foot.append(h('button', { class: 'btn ghost', onclick: () => void g.toMenu() }, 'Main menu'));
    if (g.ads.canOfferReward()) foot.append(h('button', { class: 'btn ghost', html: `${icon('ad')} Retry with full health & battery<span class="ad-badge">AD</span>`, onclick: async () => { if (await g.ads.showRewarded('retryCheckpoint')) { g.audio.play('ad_reward'); await g.respawn(true); } else g.ui.toast('No reward', 'The ad was not completed.', 'ad'); } }));
    foot.append(h('button', { class: 'btn', 'data-testid': 'retry', onclick: () => void g.respawn(false) }, 'Retry from checkpoint'));
  }

  chapterComplete(n: number): void {
    const g = this.g; const c = CHAPTERS[n - 1]; const run = g.state.run;
    const { body, foot } = this.panel('chapter-complete', `${c.title} — Complete`, c.subtitle, { closable: false });
    const mins = Math.floor(run.playSeconds / 60);
    body.append(h('div', { style: 'min-width:min(520px,86vw)' },
      h('div', { class: 'stat' }, h('span', {}, 'Evidence collected'), h('b', {}, `${run.evidence.length} / ${EVIDENCE.length}`)),
      h('div', { class: 'stat' }, h('span', {}, 'Key evidence'), h('b', {}, `${countEvidence(run, true)} / ${KEY_EVIDENCE_COUNT}`)),
      h('div', { class: 'stat' }, h('span', {}, 'Total play time'), h('b', {}, `${mins} min`)),
      h('div', { class: 'stat' }, h('span', {}, 'Difficulty'), h('b', {}, DIFFICULTIES[run.difficulty].label)),
      n < 5 ? h('p', { class: 'muted', style: 'margin-top:14px' }, `Next: Chapter ${n + 1} — ${CHAPTERS[n].title}`) : null));
    if (g.ads.canOfferReward()) foot.append(this.rewardButton('chapterBonus', 'Bonus cosmetic'));
    foot.append(h('button', { class: 'btn ghost', onclick: () => void g.toMenu() }, 'Main menu'), h('button', { class: 'btn', 'data-testid': 'next-chapter', onclick: () => { g.ui.close('chapter-complete'); void g.afterChapterScreen(n); } }, 'Continue'));
  }

  async ending(e: EndingDef, slides: string[]): Promise<void> {
    const el = h('div', { class: 'screen solid', style: 'flex-direction:column;gap:26px' });
    this.g.ui.push('ending', el);
    await this.g.ui.fade(false, 800);
    const kicker = h('div', { class: 'kicker' }, `Ending ${e.letter}`); const title = h('h1', { class: 'game-title', style: 'font-size:clamp(30px,5vw,64px)' }, e.title);
    el.append(kicker, title);
    let skip = false; const sk = h('button', { class: 'skip-hint', style: 'bottom:calc(24px + var(--safe-b))', onclick: () => { skip = true; } }, 'Skip ›'); el.append(sk);
    await this.waitOrSkip(3000, () => skip);
    title.remove(); kicker.remove();
    for (const s of slides) {
      if (skip) break;
      const p = h('div', { class: 'ending-slide' }, s); el.append(p);
      await this.waitOrSkip(Math.max(4200, s.length * 55), () => skip);
      p.style.transition = 'opacity .8s'; p.style.opacity = '0'; await wait(800); p.remove();
    }
    sk.remove();
    const p = this.g.state.profile;
    el.append(h('div', { class: 'kicker' }, `Endings discovered: ${p.endingsUnlocked.length} / 3`), h('h2', { style: 'font-family:var(--font-title);letter-spacing:.12em;font-weight:500' }, e.title));
    await new Promise<void>((res) => el.append(h('button', { class: 'btn', onclick: () => res() }, 'Continue')));
    this.g.ui.close('ending');
  }

  private async waitOrSkip(ms: number, skipped: () => boolean): Promise<void> { const end = performance.now() + ms; while (performance.now() < end && !skipped()) await wait(100); }

  async credits(auto: boolean): Promise<void> {
    const lines: [string, string[]][] = [
      ['A game by', [BRANDING.studio]], ['Story & design', ['The Last Signal Team']], ['Engine', ['Babylon.js (Apache-2.0)']],
      ['3D models, textures & HDRIs', ['Poly Haven — CC0 (polyhaven.com)', 'Authors credited in docs/ASSET_LICENSES.md']],
      ['Music & sound', ['Original synthesized score and effects', 'generated with scripts/generate-audio.mjs']],
      ['Packaging', ['Capacitor (MIT)', '@capacitor-community/admob (MIT)']], ['Cast', ['Adam Carter', 'Tomas Reyes', 'Dr. Lena Moreau', 'Dr. Anders Halvorsen', 'The voice on 147.300 MHz']],
      ['Thank you for playing', ['Some transmissions should never be answered.']],
    ];
    return new Promise<void>((res) => {
      const inner = h('div', { class: 'inner' }, h('h1', { class: 'game-title', html: 'THE LAST <span class="sig">SIGNAL</span>' }), ...lines.flatMap(([t, ps]) => [h('h3', {}, t), ...ps.map((x) => h('p', {}, x))]));
      const el = h('div', { class: 'screen solid' }, h('div', { class: 'credits-roll' }, inner), h('button', { class: 'skip-hint', style: 'bottom:calc(24px + var(--safe-b))', onclick: () => this.g.ui.close('credits') }, auto ? 'Skip ›' : 'Close'));
      if (this.g.settings.value.accessibility.reducedMotion) inner.style.animationDuration = '90s';
      const t = setTimeout(() => this.g.ui.close('credits'), 62000);
      this.g.ui.push('credits', el, () => { clearTimeout(t); res(); });
      if (!auto) this.g.audio.playMusic('music_credits', 1.5);
    }).then(() => { if (!auto && this.g.mode === 'menu') this.g.audio.playMusic('music_menu', 2); });
  }

  // ====================== profile screens ======================
  achievementsScreen(): void {
    const { body, foot } = this.panel('achievements', 'Achievements', 'Progress', { wide: true });
    body.append(h('div', { class: 'grid cols-2' }, ...this.g.achievements.list().map((a) => h('div', { class: `ach ${a.unlocked ? '' : 'locked'}` }, h('span', { html: icon(a.def.icon) }), h('div', { style: 'flex:1' }, h('div', { style: 'font-weight:600' }, a.def.title), h('div', { class: 'muted', style: 'font-size:13px' }, a.def.description), a.target > 1 ? h('div', { class: 'pbar' }, h('div', { style: `width:${Math.min(100, (a.progress / a.target) * 100)}%` })) : null, a.target > 1 ? h('div', { class: 'muted', style: 'font-size:11px;margin-top:4px' }, `${Math.min(a.progress, a.target)} / ${a.target}`) : null)))));
    foot.append(h('button', { class: 'btn', onclick: () => this.g.ui.close('achievements') }, 'Close'));
  }

  statistics(): void {
    const s = this.g.state.profile.stats; const p = this.g.state.profile;
    const { body, foot } = this.panel('statistics', 'Statistics', 'Profile');
    const row = (k: string, v: string | number) => h('div', { class: 'stat' }, h('span', {}, k), h('b', {}, String(v)));
    body.append(h('div', { style: 'min-width:min(520px,86vw)' }, row('Total play time', `${Math.floor(s.totalPlaySeconds / 3600)} h ${Math.floor((s.totalPlaySeconds % 3600) / 60)} min`), row('Chapters completed', `${p.chaptersCompleted.length} / 5`), row('Endings discovered', `${p.endingsUnlocked.length} / 3`), row('Evidence found (unique)', `${p.evidenceSeen.length} / ${EVIDENCE.length}`), row('Puzzles solved', s.puzzlesSolved), row('Items collected', s.itemsCollected), row('Distance walked', `${(s.distanceWalked / 1000).toFixed(2)} km`), row('Deaths', s.deaths), row('Games started', s.gamesStarted), row('Optional ads watched', s.adsWatched)));
    foot.append(h('button', { class: 'btn', onclick: () => this.g.ui.close('statistics') }, 'Close'));
  }

  premium(): void {
    const g = this.g; const pm = g.purchases;
    const { body, foot } = this.panel('premium', 'Premium', 'Optional support', { wide: true });
    body.append(h('p', { class: 'muted', style: 'margin-top:0' }, 'The complete story is free. These optional items support development.'));
    if (!pm.available) body.append(h('div', { class: 'hint-box' }, pm.reason || 'Store unavailable.'));
    body.append(h('div', { class: 'grid cols-2' }, ...pm.products().map((p) => {
      const owned = pm.has(p.entitlement);
      return h('div', { class: 'card', style: 'cursor:default' }, h('h3', {}, p.title), h('p', {}, p.description), h('div', { style: 'margin-top:12px' }, owned ? h('span', { style: 'color:var(--ok)' }, '✓ Owned') : h('button', { class: 'btn small', disabled: !pm.available, onclick: async () => { try { await pm.buy(p.id); } catch (e) { g.ui.toast('Purchase', String((e as Error).message), 'note'); } } }, pm.available ? 'Buy' : 'Unavailable')));
    })));
    if (g.state.profile.entitlements.includes('themes')) body.append(h('div', { style: 'margin-top:14px' }, h('div', { class: 'kicker' }, 'Environment theme'), h('div', { class: 'seg', style: 'margin-top:8px' }, ...['default', 'winterTheme', 'amberTheme'].map((t) => h('button', { class: (g.state.profile.cosmetics.find((c) => c.endsWith('Theme')) ?? 'default') === t ? 'on' : '', onclick: () => { g.state.profile.cosmetics = g.state.profile.cosmetics.filter((c) => !c.endsWith('Theme')).concat(t === 'default' ? [] : [t]); g.state.save('theme'); g.applySettings(); g.ui.close('premium'); this.premium(); } }, t.replace('Theme', ''))))));
    body.append(h('div', { style: 'margin-top:18px' }, h('div', { class: 'kicker' }, 'Free bonus'), h('p', { class: 'muted' }, `Cosmetics unlocked: ${g.state.profile.cosmetics.filter((c) => !c.endsWith('Theme')).length} / 4`), g.ads.canOfferReward() ? this.rewardButton('bonusCosmetic', 'Unlock a cosmetic') : h('p', { class: 'muted', style: 'font-size:12px' }, 'Optional ad rewards are available in the Android app.')));
    foot.append(h('button', { class: 'btn ghost', disabled: !pm.available, onclick: () => void pm.restore() }, 'Restore purchases'), h('button', { class: 'btn', onclick: () => g.ui.close('premium') }, 'Close'));
  }

  contextLost(on: boolean): void {
    const id = 'ctx-lost';
    if (on) { const el = h('div', { class: 'context-lost' }, h('div', { style: 'text-align:center' }, h('h2', {}, 'Graphics paused'), h('p', { class: 'muted' }, 'The graphics device was reset. Restoring…'))); el.id = id; this.g.ui.root.append(el); }
    else document.getElementById(id)?.remove();
  }
}
