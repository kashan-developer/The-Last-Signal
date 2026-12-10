import { Engine, Scene, Vector3, WebGPUEngine, type AbstractEngine } from '@babylonjs/core';
import { AudioManager } from '../audio/AudioManager';
import { SettingsStore } from '../storage/Settings';
import { SaveManager, restoreFromIndexedDB } from '../storage/SaveManager';
import { GameState } from './GameState';
import { InputManager } from '../input/InputManager';
import { UIManager } from '../ui/UIManager';
import { GraphicsManager, GRADES } from '../rendering/GraphicsManager';
import { DialogueSystem } from '../dialogue/DialogueSystem';
import { MissionManager } from '../missions/MissionManager';
import { AdManager } from '../monetization/AdManager';
import { NativeAdMobProvider, SimulatedAdProvider } from '../monetization/providers';
import { PurchaseManager } from '../monetization/PurchaseManager';
import { Analytics } from '../analytics/Analytics';
import { AchievementManager } from '../achievements/AchievementManager';
import { World } from './World';
import { Screens } from '../ui/screens';
import { MobileControls } from '../ui/MobileControls';
import { CHAPTER_MODULES, type ChapterModule } from '../scenes/chapters';
import { MenuScene } from '../scenes/MenuScene';
import { chapterDef, MAJOR_PUZZLES } from '../story/missions';
import { ENDINGS, type EndingId } from '../story/endings';
import { EVIDENCE, evidenceById } from '../config/evidence';
import { FLASHLIGHT, PLAYER, type Difficulty } from '../config/game';
import { AD_CONFIG, type RewardPlacement } from '../config/ads';
import { isDev, isE2E, isNative } from '../utils/platform';
import { wait } from '../utils/dom';
import type { FlagValue } from '../storage/types';

export type Mode = 'boot' | 'menu' | 'loading' | 'playing' | 'paused' | 'dead' | 'ending';

/** Top-level orchestrator: engine, services, chapter lifecycle, player vitals, menus and monetization hooks. */
export class Game {
  engine!: AbstractEngine;
  canvas: HTMLCanvasElement;
  settings = new SettingsStore();
  saves = new SaveManager();
  state!: GameState;
  audio = new AudioManager();
  input: InputManager;
  ui: UIManager;
  gfx!: GraphicsManager;
  dialogue!: DialogueSystem;
  missions!: MissionManager;
  ads: AdManager;
  purchases!: PurchaseManager;
  analytics = new Analytics();
  achievements!: AchievementManager;
  screens!: Screens;
  mobile!: MobileControls;
  world: World | null = null;
  chapter: ChapterModule | null = null;
  menuScene: MenuScene | null = null;
  mode: Mode = 'boot';
  private pauseReasons = new Set<string>();
  private lastFrame = performance.now();
  private regenAccum = 0;
  private lowBatteryOffered = false;
  private lowHealthOffered = false;
  private saveTimer = 0;
  private dying = false;
  loadStatus = '';

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.input = new InputManager(canvas);
    this.ui = new UIManager(uiRoot, this.audio);
    const provider = isNative() ? new NativeAdMobProvider() : (isDev || isE2E) ? new SimulatedAdProvider() : null;
    this.ads = new AdManager(provider);
  }

  // ======================= boot =======================
  async boot(): Promise<void> {
    await restoreFromIndexedDB();
    const loaded = this.saves.load();
    this.state = new GameState(this.saves, loaded.data);
    this.purchases = new PurchaseManager(this.state.profile.entitlements);
    this.achievements = new AchievementManager(() => this.state.profile);
    this.missions = new MissionManager(() => this.state.run);
    this.dialogue = new DialogueSystem(this.ui, this.audio, this.state);
    this.screens = new Screens(this);
    this.wireEvents();
    await this.createEngine();
    this.mobile = new MobileControls(this.ui.root, this.input, this);
    this.applySettings();
    this.settings.on('changed', () => this.applySettings());
    if (loaded.status === 'corrupted-reset') setTimeout(() => this.ui.toast('Save data', 'Your save file was damaged and could not be read. A fresh profile was created.', 'note'), 3000);
    if (loaded.status === 'recovered-backup') setTimeout(() => this.ui.toast('Save data', 'Restored your progress from the backup save.', 'note'), 3000);
    this.ads.noInterstitials = this.purchases.has('noInterstitials');
    this.purchases.on('entitlements', (e) => { this.state.profile.entitlements = e; this.ads.noInterstitials = this.purchases.has('noInterstitials'); this.state.save('purchase'); });
    void this.purchases.init().catch((e) => console.warn('[iap]', e));
    this.analytics.setConsent(this.settings.value.privacy.analyticsConsent);
    this.analytics.installErrorHandlers();
    if (!this.state.profile.firstLaunchAt || this.state.profile.stats.gamesStarted === 0) this.analytics.track('first_open');
    this.installLifecycle();
    this.engine.runRenderLoop(() => this.frame());
  }

  private async createEngine(): Promise<void> {
    const g = this.settings.value.graphics;
    if (g.renderer === 'webgpu' && (await WebGPUEngine.IsSupportedAsync)) {
      try {
        const e = new WebGPUEngine(this.canvas, { antialias: false, adaptToDeviceRatio: false, powerPreference: 'high-performance' });
        await e.initAsync();
        this.engine = e;
      } catch (err) { console.warn('[engine] WebGPU failed, falling back to WebGL2', err); }
    }
    if (!this.engine) {
      this.engine = new Engine(this.canvas, false, { preserveDrawingBuffer: isE2E, stencil: true, antialias: false, powerPreference: 'high-performance', disableWebGL2Support: false, failIfMajorPerformanceCaveat: false }, false);
    }
    this.engine.enableOfflineSupport = false;
    this.gfx = new GraphicsManager(this.engine, g);
    window.addEventListener('resize', () => this.engine.resize());
    this.engine.onContextLostObservable.add(() => this.screens.contextLost(true));
    this.engine.onContextRestoredObservable.add(() => this.screens.contextLost(false));
  }

  applySettings(): void {
    const s = this.settings.value;
    this.audio.applySettings(s.audio);
    this.ui.applyAccessibility(s.accessibility);
    this.input.settings = s.controls;
    this.gfx.settings = s.graphics;
    this.gfx.themeOverride = this.state.profile.entitlements.includes('themes') ? (this.state.profile.cosmetics.find((c) => c.endsWith('Theme')) ?? null) : null;
    this.gfx.applyResolution();
    this.mobile?.apply(s.controls);
    if (this.world) {
      const p = this.world.player;
      p.mouseSens = s.controls.mouseSensitivity; p.touchSens = s.controls.touchSensitivity; p.invertY = s.controls.invertY;
      p.headBob = s.controls.headBob && !s.accessibility.reducedMotion; p.cameraShake = s.controls.cameraShake && !s.accessibility.reducedMotion;
      this.world.interactions.highContrast = s.accessibility.highContrastIndicators;
      this.world.cine.reducedMotion = s.accessibility.reducedMotion;
      this.world.scene.fogDensity = this.chapter ? this.chapter.fog * (160 / Math.max(60, s.graphics.viewDistance)) ** 0.5 : this.world.scene.fogDensity;
      this.world.player.camera.maxZ = s.graphics.viewDistance + 60;
    }
    this.analytics.setConsent(s.privacy.analyticsConsent);
  }

  private wireEvents(): void {
    this.input.on('action', (a) => this.onAction(a));
    this.input.on('anyInput', () => this.audio.unlock());
    window.addEventListener('pointerdown', () => this.audio.unlock(), { capture: true });
    this.state.on('changed', () => { this.missions.evaluate(); this.refreshObjective(); });
    this.missions.on('objectiveCompleted', ({ objective }) => { if (objective.optional) this.ui.toast('Optional objective', objective.text, 'check'); });
    this.missions.on('missionCompleted', (m) => {
      this.audio.play('mission_complete');
      this.ui.toast('Mission complete', m.title, 'check');
      this.analytics.track('mission_complete', { chapter: this.missions.chapter, mission: m.id });
      if (m.onComplete?.checkpoint) this.checkpoint();
      if (m.onComplete?.dialogue) void this.dialogue.play(m.onComplete.dialogue);
    });
    this.missions.on('missionStarted', (m) => { this.ui.toast('New objective', m.title, 'signal'); });
    this.missions.on('chapterObjectivesDone', (n) => void this.completeChapter(n));
    this.achievements.on('unlocked', (a) => { this.audio.play('achievement'); this.ui.toast('Achievement unlocked', a.title, a.icon, 'achievement'); this.state.save('achievement'); });
    this.ads.on('showing', () => { this.audio.suspend('ad'); this.setGameplayPaused(true, 'ad'); });
    this.ads.on('closed', () => { this.audio.resume('ad'); this.setGameplayPaused(false, 'ad'); });
    this.ads.on('rewarded', ({ placement }) => { this.analytics.track('ad_reward', { placement }); this.state.profile.stats.adsWatched++; });
    this.ads.on('error', (e) => { if (isDev) console.info('[ads]', e.kind, e.message); });
  }

  private installLifecycle(): void {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.audio.suspend('hidden'); if (this.mode === 'playing') this.pause(); if (this.state.hasRun) this.state.save('background'); }
      else this.audio.resume('hidden');
    });
    if (isNative()) {
      void import('@capacitor/app').then(({ App }) => {
        void App.addListener('backButton', () => this.onBack());
        void App.addListener('pause', () => { this.audio.suspend('hidden'); if (this.mode === 'playing') this.pause(); if (this.state.hasRun) this.state.save('background'); });
        void App.addListener('resume', () => this.audio.resume('hidden'));
      });
      void import('@capacitor/screen-orientation').then(({ ScreenOrientation }) => ScreenOrientation.lock({ orientation: 'landscape' })).catch(() => {});
      void import('@capacitor/status-bar').then(({ StatusBar }) => StatusBar.hide()).catch(() => {});
    }
  }

  /** Android back button: close the top screen, pause gameplay, or confirm exit from the main menu. */
  onBack(): void {
    if (this.world?.cine.playing) { this.world.cine.skip(); return; }
    if (this.ui.anyOpen) { if (this.ui.top !== 'main' && this.ui.top !== 'gameover' && this.ui.top !== 'chapter-complete') this.ui.pop(); return; }
    if (this.mode === 'playing') { this.pause(); return; }
    if (this.mode === 'menu') void this.ui.confirm('Exit game?', 'Your progress is saved automatically.', 'Exit', 'Stay').then((ok) => { if (ok) void import('@capacitor/app').then(({ App }) => App.exitApp()); });
  }

  // ======================= frame loop =======================
  private frame(): void {
    const now = performance.now();
    const limit = this.settings.value.graphics.fpsLimit;
    if (limit && now - this.lastFrame < 1000 / limit - 2) return;
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.input.update();
    if (this.menuScene) { this.menuScene.update(dt); this.menuScene.scene.render(); return; }
    const w = this.world;
    if (!w) return;
    const paused = this.pauseReasons.size > 0 || this.mode !== 'playing';
    if (!paused) this.tick(w, dt);
    else if (this.mode === 'paused' && now % 3 > 1) return; // render paused scene at reduced rate (battery)
    w.scene.render();
    this.screens.fps?.(this.engine.getFps());
  }

  private tick(w: World, dt: number): void {
    const run = this.state.run;
    w.player.frozen = w.cine.playing;
    const walked0 = w.player.distanceWalked;
    w.player.update(dt);
    w.interactions.update();
    w.update(dt);
    this.chapter?.update?.(w, dt);
    // flashlight battery
    if (run.flashlightOn && this.state.has('flashlight')) {
      this.state.setBattery(run.battery - this.state.tuning.batteryDrainPerSecond * dt);
      if (run.battery <= 0) { run.flashlightOn = false; this.ui.toast('Flashlight', 'The battery is dead.', 'battery'); }
      if (run.battery < FLASHLIGHT.lowBatteryThreshold && !this.lowBatteryOffered) { this.lowBatteryOffered = true; this.screens.offerReward('extraBattery'); }
    }
    w.player.setFlashlight(run.flashlightOn && this.state.has('flashlight'), run.battery);
    // health regen
    const regen = this.state.tuning.healthRegenPerSecond;
    if (regen > 0 && run.health < 100) { this.regenAccum += regen * dt; if (this.regenAccum >= 1) { this.state.setHealth(run.health + Math.floor(this.regenAccum)); this.regenAccum %= 1; } }
    run.playSeconds += dt; this.state.profile.stats.totalPlaySeconds += dt;
    this.state.profile.stats.distanceWalked += w.player.distanceWalked - walked0;
    this.ui.setVitals(run.health, w.player.stamina, run.battery, this.state.has('flashlight'));
    const f = w.interactions.focused;
    this.ui.setPrompt(f ? w.interactions.promptOf(f) : null, this.input.lastDevice === 'gamepad' ? 'X' : 'E');
    this.mobile.setInteractReady(!!f);
    this.saveTimer += dt;
    if (this.saveTimer > 30) { this.saveTimer = 0; this.state.save('autosave'); }
  }

  // ======================= input actions =======================
  private onAction(a: string): void {
    if (a === 'skip' || a === 'interact') { if (this.world?.cine.playing && a === 'skip') { this.world.cine.skip(); return; } if (this.dialogue.active) { this.dialogue.next(); if (a === 'skip') return; } }
    if (a === 'pause') {
      if (this.ui.isOpen('confirm')) return;
      if (this.ui.anyOpen && this.mode !== 'menu') { const top = this.ui.top; if (top && !['gameover', 'chapter-complete', 'ending'].includes(top)) this.ui.pop(); return; }
      if (this.mode === 'playing' && !this.world?.cine.playing) this.pause();
      return;
    }
    if (this.mode !== 'playing' || !this.world || this.pauseReasons.size || this.world.cine.playing) {
      if ((a === 'inventory' && this.ui.top === 'inventory') || (a === 'journal' && this.ui.top === 'journal')) this.ui.pop();
      return;
    }
    const w = this.world;
    switch (a) {
      case 'interact': if (!this.dialogue.active) void w.interactions.interact(); break;
      case 'flashlight': this.toggleFlashlight(); break;
      case 'jump': w.player.jump(); break;
      case 'crouch': w.player.toggleCrouch(); break;
      case 'inventory': this.screens.inventory(); break;
      case 'journal': this.screens.journal(); break;
      case 'objectives': this.screens.objectives(); break;
      case 'useBattery': this.useItem('battery'); break;
      case 'useMedkit': this.useItem('medkit'); break;
    }
  }

  toggleFlashlight(): void {
    if (!this.state.has('flashlight')) { this.ui.toast('Flashlight', 'You don\'t have a flashlight yet.', 'flashlight'); return; }
    const run = this.state.run;
    if (run.battery <= 0 && !run.flashlightOn) { this.ui.toast('Flashlight', 'Dead battery. Press R to use a spare.', 'battery'); this.audio.play('flashlight_off'); return; }
    run.flashlightOn = !run.flashlightOn;
    this.audio.play(run.flashlightOn ? 'flashlight_on' : 'flashlight_off');
  }

  useItem(id: string): boolean {
    const run = this.state.run;
    if (id === 'battery') {
      if (!this.state.has('battery')) { this.ui.toast('Battery', 'No spare batteries.', 'battery'); return false; }
      if (run.battery > 0.95) { this.ui.toast('Battery', 'The flashlight is already fully charged.', 'battery'); return false; }
      this.state.removeItem('battery'); this.state.setBattery(1); this.lowBatteryOffered = false; this.audio.play('battery_replace'); this.ui.toast('Battery', 'Flashlight recharged.', 'battery'); return true;
    }
    if (id === 'medkit') {
      if (!this.state.has('medkit')) { this.ui.toast('Medical supplies', 'You have none.', 'medkit'); return false; }
      if (run.health >= 100) { this.ui.toast('Medical supplies', 'You are not hurt.', 'medkit'); return false; }
      this.state.removeItem('medkit'); this.state.setHealth(run.health + 50); this.lowHealthOffered = false; this.audio.play('heal'); return true;
    }
    return false;
  }

  // ======================= vitals =======================
  damage(amount: number, kind: string): void {
    if (this.mode !== 'playing' || !this.world || this.dying) return;
    const run = this.state.run;
    const dmg = amount * this.state.tuning.damageMultiplier;
    if (dmg <= 0) return;
    const before = run.health;
    this.state.setHealth(run.health - dmg);
    if (Math.floor(before / 8) !== Math.floor(run.health / 8)) { this.audio.play('damage', { volume: 0.7 }); this.ui.damageFlash(0.8); this.world.player.addShake(0.25); this.audio.vibrate(60); }
    if (run.health < 30 && !this.lowHealthOffered) { this.lowHealthOffered = true; this.screens.offerReward('medicalSupply'); }
    if (run.health <= 0) void this.die(kind);
  }

  private async die(kind: string): Promise<void> {
    this.dying = true;
    this.mode = 'dead';
    this.state.profile.stats.deaths++;
    this.analytics.track('player_death', { chapter: this.state.run.chapter, reason: kind });
    this.audio.play('death'); this.audio.playMusic('music_gameover', 1);
    this.input.exitPointerLock();
    await this.ui.fade(true, 1400);
    this.screens.gameOver(kind);
    this.dying = false;
  }

  /** Respawn at the last checkpoint (free) — rewarded variant restores full health and battery. */
  async respawn(rewarded: boolean): Promise<void> {
    const run = this.state.run; const w = this.world; if (!w) return;
    const cp = run.checkpoint && run.checkpoint.chapter === run.chapter ? run.checkpoint : null;
    const spawn = cp ? { pos: new Vector3(cp.x, cp.y, cp.z), yaw: cp.yaw } : this.chapter!.spawn(w);
    w.player.teleport(spawn.pos, spawn.yaw);
    this.state.setHealth(rewarded ? AD_CONFIG.rewards.retryCheckpoint.health : this.state.tuning.retryHealth);
    if (rewarded) this.state.setBattery(Math.max(run.battery, AD_CONFIG.rewards.retryCheckpoint.battery));
    this.ui.closeAll();
    this.mode = 'playing';
    this.audio.playMusic(this.chapter!.music);
    await this.ui.fade(false, 900);
    this.ui.showHud(true);
    this.input.gameplayActive = true; this.input.requestPointerLock();
  }

  // ======================= progression =======================
  collectEvidence(id: string): void {
    if (!this.state.addEvidence(id)) return;
    const ev = evidenceById(id)!;
    this.ui.toast('Evidence journal', ev.title, 'journal');
    if (!this.state.profile.evidenceSeen.includes(id)) this.state.profile.evidenceSeen.push(id);
    this.achievements.progress('master_investigator', this.state.profile.evidenceSeen.length);
    if (ev.category === 'document' && ev.key) this.achievements.unlock('hidden_truth');
  }

  puzzleSolved(id: string): void {
    this.state.setFlag(`puzzle:${id}`);
    this.state.profile.stats.puzzlesSolved++;
    if (MAJOR_PUZZLES.includes(id) && !this.state.profile.puzzlesSolvedIds.includes(id)) this.state.profile.puzzlesSolvedIds.push(id);
    this.achievements.progress('puzzle_expert', this.state.profile.puzzlesSolvedIds.length);
    this.analytics.track('puzzle_complete', { chapter: this.state.run.chapter, puzzle: id });
    this.checkpoint();
  }

  setFlag(k: string, v: FlagValue = true) { this.state.setFlag(k, v); }

  checkpoint(): void {
    if (!this.world || !this.state.hasRun) return;
    const p = this.world.player;
    if (!p.grounded) return void setTimeout(() => this.checkpoint(), 500);
    this.state.run.checkpoint = { chapter: this.state.run.chapter, x: p.position.x, y: p.position.y + 0.05, z: p.position.z, yaw: p.yaw };
    this.state.save('checkpoint');
    this.audio.play('checkpoint');
    this.ui.toast('Checkpoint', 'Progress saved', 'check');
  }

  refreshObjective(): void {
    if (!this.world || !this.state.hasRun) { this.ui.setObjective(null, []); return; }
    const m = this.missions.current;
    this.ui.setObjective(m ? m.title : null, this.missions.view(m));
  }

  // ======================= chapter lifecycle =======================
  async newGame(difficulty: Difficulty, chapter = 1): Promise<void> {
    this.state.startRun(difficulty, chapter);
    this.achievements.unlock('first_signal');
    this.analytics.track('game_start', { difficulty, chapter });
    await this.loadChapter(chapter, true);
  }

  async continueGame(): Promise<void> { if (!this.state.hasRun) return; await this.loadChapter(this.state.run.chapter, false); }

  async loadChapter(n: number, fresh: boolean): Promise<void> {
    const mod = CHAPTER_MODULES[n - 1];
    const def = chapterDef(n);
    this.mode = 'loading';
    this.ui.closeAll();
    this.input.gameplayActive = false;
    this.input.exitPointerLock();
    this.ui.showHud(false);
    this.mobile.show(false);
    this.ui.showLoading(def.subtitle, def.title, def.synopsis, mod.tip);
    this.audio.unlock();
    this.audio.stopAll(0.8);
    await wait(60);
    // teardown previous
    this.menuScene?.dispose(); this.menuScene = null;
    this.world?.dispose(); this.world = null; this.chapter = null;
    this.gfx.dispose();
    this.audio.clearCache();

    const run = this.state.run;
    if (run.chapter !== n) { run.chapter = n; run.checkpoint = null; }
    if (fresh) run.checkpoint = null;
    const scene = new Scene(this.engine);
    scene.skipPointerMovePicking = true;
    scene.autoClear = true;
    const w = new World(this, scene);
    this.world = w; this.chapter = mod;
    try {
      this.ui.setLoading(0.02, 'Loading audio');
      await this.audio.preload([mod.music, ...mod.ambience, 'step_grass', 'step_wood', 'step_concrete', 'step_metal', 'step_water', 'door_open', 'item_pickup', 'thunder'], (f) => this.ui.setLoading(0.02 + f * 0.13, 'Loading audio'));
      this.ui.setLoading(0.15, 'Loading models');
      await w.assets.preload(mod.models, (f) => this.ui.setLoading(0.15 + f * 0.6, `Loading models ${Math.round(f * 100)}%`));
      if (w.assets.failed.length) console.warn('[chapter] missing models', w.assets.failed);
      this.ui.setLoading(0.78, 'Building environment');
      await mod.build(w);
      w.setupShadows(mod.outdoor);
      this.ui.setLoading(0.92, 'Compiling shaders');
      const spawn = run.checkpoint && run.checkpoint.chapter === n ? { pos: new Vector3(run.checkpoint.x, run.checkpoint.y, run.checkpoint.z), yaw: run.checkpoint.yaw } : mod.spawn(w);
      w.player.teleport(spawn.pos, spawn.yaw);
      this.gfx.setup(scene, w.player.camera, GRADES[mod.grade]);
      w.player.tuning = { batteryDrain: this.state.tuning.batteryDrainPerSecond, staminaDrain: this.state.tuning.staminaDrainPerSecond, staminaRegen: this.state.tuning.staminaRegenPerSecond };
      w.player.onLand = (speed) => { if (speed >= 999) { this.damage(1000, 'fall'); return; } if (speed > PLAYER.fallDamageSpeed) this.damage((speed - PLAYER.fallDamageSpeed) * 9, 'fall'); };
      w.player.onExhausted = () => this.audio.play('exhausted');
      this.applySettings();
      await scene.whenReadyAsync();
      this.missions.load(n);
      this.state.save('chapter-load');
    } catch (e) {
      console.error('[chapter] load failed', e);
      this.analytics.track('load_failure', { chapter: n, reason: String(e).slice(0, 80) });
      await this.ui.hideLoading();
      await this.ui.confirm('Loading failed', `Chapter ${n} could not be loaded (${String(e).slice(0, 120)}). Return to the main menu?`, 'Main menu', 'Retry').then((menu) => menu ? this.toMenu() : this.loadChapter(n, fresh));
      return;
    }
    this.analytics.track('chapter_start', { chapter: n, difficulty: run.difficulty });
    this.audio.playMusic(mod.music, 3);
    this.audio.setAmbience(mod.ambience, 3);
    await this.ui.hideLoading();
    this.mode = 'playing';
    this.ui.showHud(true);
    this.mobile.show(true);
    this.refreshObjective();
    this.input.gameplayActive = true;
    const first = !this.state.is(`chapter_started:${n}`);
    this.state.setFlag(`chapter_started:${n}`);
    if (first) await this.ui.banner(def.subtitle, def.title, 2600);
    await mod.onStart?.(w, first);
    this.missions.evaluate();
    this.refreshObjective();
    this.input.requestPointerLock();
  }

  private completing = false;
  async completeChapter(n: number): Promise<void> {
    if (this.completing || !this.world || !this.chapter) return;
    this.completing = true;
    try {
      const p = this.state.profile;
      if (!p.chaptersCompleted.includes(n)) p.chaptersCompleted.push(n);
      p.chaptersUnlocked = Math.max(p.chaptersUnlocked, Math.min(5, n + 1));
      if (n === 1) this.achievements.unlock('forest_explorer');
      this.analytics.track('chapter_complete', { chapter: n, seconds: Math.round(this.state.run.playSeconds) });
      if (n === 5) return; // chapter 5 ends through the ending sequence
      await this.chapter.onComplete?.(this.world);
      this.audio.play('chapter_complete');
      this.state.run.chapter = Math.min(5, n + 1); this.state.run.checkpoint = null;
      this.state.save('chapter-complete');
      this.mode = 'paused';
      this.input.exitPointerLock();
      this.screens.chapterComplete(n);
    } finally { this.completing = false; }
  }

  async afterChapterScreen(n: number): Promise<void> {
    await this.ads.maybeShowInterstitialAfterChapter();
    await this.loadChapter(n + 1, true);
  }

  async playEnding(id: EndingId): Promise<void> {
    const run = this.state.run; const p = this.state.profile;
    this.mode = 'ending';
    this.input.gameplayActive = false; this.input.exitPointerLock();
    this.ui.showHud(false); this.mobile.show(false);
    if (!p.endingsUnlocked.includes(id)) p.endingsUnlocked.push(id);
    if (!p.chaptersCompleted.includes(5)) p.chaptersCompleted.push(5);
    this.achievements.unlock('last_transmission');
    if (id === 'truth') this.achievements.unlock('truth_seeker');
    if (run.difficulty === 'survival') this.achievements.unlock('fearless');
    if (run.flags.tomas_freed || run.flags.lena_trusted || run.flags.ward_released) this.achievements.unlock('survivor');
    this.achievements.progress('complete_story', p.endingsUnlocked.length);
    this.analytics.track('ending_unlocked', { ending: id, difficulty: run.difficulty });
    this.state.setFlag('ending_complete'); this.state.save('ending');
    const e = ENDINGS[id];
    this.audio.playMusic(e.music, 2);
    await this.screens.ending(e, e.slides(run));
    this.audio.playMusic('music_credits', 2);
    await this.screens.credits(true);
    await this.toMenu();
  }

  // ======================= menus =======================
  async toMenu(): Promise<void> {
    this.mode = 'loading';
    if (this.state.hasRun && this.world) this.state.save('to-menu');
    this.ui.closeAll(); this.ui.showHud(false); this.mobile.show(false);
    this.input.gameplayActive = false; this.input.exitPointerLock();
    this.audio.stopAll(0.6);
    await this.ui.fade(true, 500);
    this.world?.dispose(); this.world = null; this.chapter = null;
    this.gfx.dispose();
    if (!this.menuScene) {
      this.menuScene = new MenuScene(this.engine, this.settings.value.graphics.particleQuality);
      await this.menuScene.build();
      this.gfx.setup(this.menuScene.scene, this.menuScene.camera, GRADES.storm);
      this.menuScene.onLightning = (s) => { this.gfx.flash(this.menuScene!.scene, s * 0.8, this.settings.value.accessibility.reducedFlashing); setTimeout(() => this.audio.play(s > 1 ? 'thunder' : 'thunder_far', { volume: 0.6 }), 400 + Math.random() * 1500); };
    }
    this.mode = 'menu';
    this.audio.playMusic('music_menu', 2);
    this.audio.setAmbience(['amb_rain', 'amb_wind']);
    this.audio.ambienceVolume('amb_rain', 0.5);
    this.screens.mainMenu();
    await this.ui.fade(false, 1200);
  }

  pause(): void {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.input.exitPointerLock();
    this.audio.suspend('pause');
    this.state.save('pause');
    this.screens.pause();
  }
  resume(): void {
    if (this.mode !== 'paused') return;
    this.ui.closeAll();
    this.mode = 'playing';
    this.audio.resume('pause');
    this.input.requestPointerLock();
  }

  /** Temporary gameplay pause for puzzles/ads/menus opened during play (does not show the pause menu). */
  setGameplayPaused(on: boolean, reason: string): void {
    if (on) this.pauseReasons.add(reason); else this.pauseReasons.delete(reason);
    if (this.world) this.world.player.frozen = this.pauseReasons.size > 0;
    if (on) this.input.exitPointerLock(); else if (this.pauseReasons.size === 0 && this.mode === 'playing' && !this.ui.anyOpen) this.input.requestPointerLock();
  }

  /** Rewarded ad placements; reward applied only after the verified callback. */
  async watchRewarded(placement: RewardPlacement): Promise<boolean> {
    const ok = await this.ads.showRewarded(placement);
    if (!ok) { this.ui.toast('No reward', 'The ad was not completed, so no reward was granted.', 'ad'); return false; }
    this.audio.play('ad_reward');
    const run = this.state.hasRun ? this.state.run : null;
    switch (placement) {
      case 'extraBattery': this.state.addItem('battery', 1); this.ui.toast('Reward', '+1 Battery', 'battery'); break;
      case 'medicalSupply': this.state.addItem('medkit', 1); this.ui.toast('Reward', '+1 Medical supplies', 'medkit'); break;
      case 'puzzleHint': if (run) run.hints += 1; break;
      case 'chapterBonus': case 'bonusCosmetic': {
        const pool = ['journal_cover_storm', 'journal_cover_signal', 'flashlight_amber', 'flashlight_cold'];
        const next = pool.find((c) => !this.state.profile.cosmetics.includes(c));
        if (next) { this.state.profile.cosmetics.push(next); this.ui.toast('Cosmetic unlocked', next.replace(/_/g, ' '), 'star'); } else this.ui.toast('Reward', 'You already own every cosmetic.', 'star');
        break;
      }
      case 'retryCheckpoint': break;
    }
    this.state.save('reward');
    return true;
  }

  /** Hint gating: free on Story/Normal (if hints enabled), otherwise use a spare hint or a rewarded ad. */
  async requestHint(): Promise<boolean> {
    if (!this.settings.value.accessibility.puzzleHints) return false;
    if (this.state.tuning.hintsFree) return true;
    const run = this.state.run;
    if (run.hints > 0) { run.hints--; return true; }
    if (this.ads.canOfferReward()) { const ok = await this.ui.confirm('Need a hint?', 'Watch an optional short ad to reveal a hint. You can always solve the puzzle without it.', 'Watch ad', 'No thanks'); if (ok && (await this.watchRewarded('puzzleHint'))) { run.hints--; return true; } return false; }
    this.ui.toast('Hints', 'No hints available in Survival Mode right now.', 'hint');
    return false;
  }

  get evidenceTotal() { return EVIDENCE.length; }
}
