import { Animation, Curve3, EasingFunction, FreeCamera, SineEase, Vector3, type Camera, type Scene } from '@babylonjs/core';
import type { UIManager } from '../ui/UIManager';
import type { DialogueSystem } from '../dialogue/DialogueSystem';
import type { GraphicsManager } from '../rendering/GraphicsManager';
import { h } from '../utils/dom';

export interface Shot {
  /** camera path points (Catmull-Rom smoothed when >2) */
  path: Vector3[];
  /** look-at target, or per-point targets */
  target: Vector3 | Vector3[];
  duration: number;
  fov?: number;
  /** run in parallel with this shot */
  during?: () => void | Promise<void>;
  dialogue?: string;
  shake?: number;
}
export interface CinematicOptions { shots: Shot[]; skippable?: boolean; fadeIn?: boolean; fadeOut?: boolean; letterbox?: boolean; onSkip?: () => void; }

/**
 * Engine-rendered cinematics: a dedicated camera flies spline paths with eased timing, letterboxing,
 * fades, subtitles (via DialogueSystem) and a skip button. The post-process pipeline is re-attached
 * to the cinematic camera so grading stays consistent.
 */
export class CinematicDirector {
  playing = false;
  private skipRequested = false;
  /** active cinematic camera (null when idle) */
  cam: FreeCamera | null = null;
  reducedMotion = false;

  constructor(private scene: Scene, private ui: UIManager, private dialogue: DialogueSystem, private gfx: GraphicsManager, private gameplayCamera: () => Camera) {}

  skip(): void { if (this.playing) this.skipRequested = true; }

  async play(o: CinematicOptions): Promise<boolean> {
    this.playing = true; this.skipRequested = false;
    const cam = new FreeCamera('cineCam', o.shots[0].path[0].clone(), this.scene);
    cam.minZ = 0.05; cam.maxZ = 600; this.cam = cam;
    const prev = this.scene.activeCamera;
    this.scene.activeCamera = cam;
    this.gfx.pipeline?.addCamera(cam);
    this.gfx.ssao && this.scene.postProcessRenderPipelineManager.attachCamerasToRenderPipeline('ssao', cam);
    if (o.letterbox !== false) this.ui.letterbox(true);
    this.ui.showHud(false);
    let skipBtn: HTMLButtonElement | null = null;
    if (o.skippable !== false) {
      skipBtn = h('button', { class: 'skip-hint', onclick: () => this.skip() }, 'Skip ›');
      this.ui.root.append(skipBtn);
    }
    if (o.fadeIn) { await this.ui.fade(true, 1); void this.ui.fade(false, 1200); }
    try {
      for (const shot of o.shots) {
        if (this.skipRequested) break;
        await this.runShot(cam, shot);
      }
    } finally {
      const skipped = this.skipRequested;
      if (skipped) o.onSkip?.();
      if (o.fadeOut || skipped) await this.ui.fade(true, 500);
      skipBtn?.remove();
      this.dialogue.next();
      this.ui.clearSubtitle();
      this.ui.letterbox(false);
      this.scene.activeCamera = prev ?? this.gameplayCamera();
      this.gfx.pipeline?.removeCamera(cam);
      cam.dispose(); this.cam = null;
      this.playing = false;
      if (o.fadeOut || skipped) void this.ui.fade(false, 700);
      this.ui.showHud(true);
    }
    return !this.skipRequested;
  }

  private runShot(cam: FreeCamera, shot: Shot): Promise<void> {
    return new Promise((resolve) => {
      const pts = shot.path.length > 2 ? Curve3.CreateCatmullRomSpline(shot.path, 24, false).getPoints() : shot.path.length === 2 ? Curve3.CreateCatmullRomSpline([shot.path[0], Vector3.Lerp(shot.path[0], shot.path[1], 0.5), shot.path[1]], 24, false).getPoints() : shot.path;
      const targets = Array.isArray(shot.target) ? shot.target : [shot.target, shot.target];
      const ease = new SineEase(); ease.setEasingMode(EasingFunction.EASINGMODE_EASEINOUT);
      cam.fov = shot.fov ?? 0.9;
      const start = performance.now();
      const dur = shot.duration * 1000;
      const obs = this.scene.onBeforeRenderObservable.add(() => {
        const t = Math.min(1, (performance.now() - start) / dur);
        const e = this.reducedMotion ? t : ease.ease(t);
        const f = e * (pts.length - 1); const i = Math.floor(f); const k = f - i;
        cam.position = Vector3.Lerp(pts[i], pts[Math.min(i + 1, pts.length - 1)], k);
        const tf = e * (targets.length - 1); const ti = Math.floor(tf);
        const tgt = Vector3.Lerp(targets[ti], targets[Math.min(ti + 1, targets.length - 1)], tf - ti);
        if (shot.shake && !this.reducedMotion) { const s = shot.shake * (1 - t); cam.position.addInPlaceFromFloats((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s); }
        cam.setTarget(tgt);
        if (t >= 1 || this.skipRequested) finish();
      });
      let finished = false; let dialogueDone = !shot.dialogue; let timeDone = false;
      const finish = () => { timeDone = true; if ((dialogueDone || this.skipRequested) && !finished) { finished = true; obs.remove(); resolve(); } };
      if (shot.dialogue) void this.dialogue.play(shot.dialogue).then(() => { dialogueDone = true; if (timeDone) finish(); });
      void shot.during?.();
    });
  }

  /** Simple helper animation used by doors/props during cinematics. */
  static animateFloat(_scene: Scene, target: object, prop: string, from: number, to: number, seconds: number): Promise<void> {
    return new Promise((res) => { Animation.CreateAndStartAnimation(`a_${prop}`, target, prop, 60, Math.round(60 * seconds), from, to, Animation.ANIMATIONLOOPMODE_CONSTANT, undefined, () => res()); });
  }
}
