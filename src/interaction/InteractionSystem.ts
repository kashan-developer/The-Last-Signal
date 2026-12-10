import { Animation, Color3, HighlightLayer, Mesh, Ray, TransformNode, Vector3, type AbstractMesh, type Scene, CubicEase, EasingFunction } from '@babylonjs/core';
import type { PlayerController } from '../player/PlayerController';
import { PLAYER } from '../config/game';

export interface Interactable {
  id: string;
  meshes: AbstractMesh[];
  /** prompt text, e.g. "Open door"; may be dynamic */
  prompt: string | (() => string);
  enabled?: () => boolean;
  onInteract: () => void | Promise<void>;
  /** max distance override */
  range?: number;
  /** focus point for the HUD marker */
  anchor?: () => Vector3;
}

/**
 * Raycast interaction from the screen centre. Interactive meshes get metadata.interactableId; the
 * looked-at object is outlined (subtle highlight) and the HUD shows "[E] prompt".
 */
export class InteractionSystem {
  private items = new Map<string, Interactable>();
  focused: Interactable | null = null;
  private highlight: HighlightLayer | null = null;
  onFocusChange: ((i: Interactable | null) => void) | null = null;
  busy = false;
  highContrast = false;

  constructor(private scene: Scene, private player: PlayerController, enableHighlight: boolean) {
    if (enableHighlight) {
      this.highlight = new HighlightLayer('hl', scene, { mainTextureRatio: 0.5, blurHorizontalSize: 0.6, blurVerticalSize: 0.6 });
      this.highlight.innerGlow = false; this.highlight.outerGlow = true;
    }
  }

  register(i: Interactable): Interactable {
    this.items.set(i.id, i);
    for (const m of i.meshes) { m.isPickable = true; m.metadata = { ...(m.metadata ?? {}), interactableId: i.id }; }
    return i;
  }
  /** Register every child mesh of a node. */
  registerNode(node: TransformNode | AbstractMesh, i: Omit<Interactable, 'meshes'>): Interactable {
    const meshes = node instanceof TransformNode && !(node instanceof Mesh) ? node.getChildMeshes(false) : [node as AbstractMesh, ...(node as AbstractMesh).getChildMeshes(false)];
    return this.register({ ...i, meshes, anchor: i.anchor ?? (() => (node as TransformNode).getAbsolutePosition().add(new Vector3(0, 0.3, 0))) });
  }
  unregister(id: string): void {
    const i = this.items.get(id); if (!i) return;
    if (this.focused === i) this.setFocus(null);
    for (const m of i.meshes) if (m.metadata) delete m.metadata.interactableId;
    this.items.delete(id);
  }
  get(id: string) { return this.items.get(id); }

  update(): void {
    if (this.player.frozen || this.busy) { this.setFocus(null); return; }
    const origin = this.player.camera.globalPosition;
    const dir = this.player.forward();
    const ray = new Ray(origin, dir, PLAYER.interactDistance + 1.5);
    const pick = this.scene.pickWithRay(ray, (m) => m.isPickable && m.isEnabled() && m.isVisible);
    let found: Interactable | null = null;
    if (pick?.hit && pick.pickedMesh) {
      const id = findId(pick.pickedMesh);
      const it = id ? this.items.get(id) : undefined;
      if (it && pick.distance <= (it.range ?? PLAYER.interactDistance) && (it.enabled?.() ?? true)) found = it;
    }
    this.setFocus(found);
  }

  private setFocus(i: Interactable | null): void {
    if (i === this.focused) return;
    if (this.highlight && this.focused) for (const m of this.focused.meshes) if (m instanceof Mesh) this.highlight.removeMesh(m);
    this.focused = i;
    if (this.highlight && i) {
      const c = this.highContrast ? new Color3(1, 0.85, 0.1) : new Color3(0.55, 0.75, 0.9);
      for (const m of i.meshes) if (m instanceof Mesh && m.isVisible) { try { this.highlight.addMesh(m, c); } catch { /* instanced meshes cannot be highlighted */ } }
    }
    this.onFocusChange?.(i);
  }

  async interact(): Promise<void> {
    const i = this.focused; if (!i || this.busy) return;
    this.busy = true;
    try { await i.onInteract(); } catch (e) { console.error('[interaction]', i.id, e); } finally { this.busy = false; }
  }

  promptOf(i: Interactable): string { return typeof i.prompt === 'function' ? i.prompt() : i.prompt; }

  dispose(): void { this.items.clear(); this.highlight?.dispose(); this.focused = null; }
}

function findId(m: AbstractMesh | null): string | undefined {
  let n: AbstractMesh | TransformNode | null = m;
  while (n) { const id = (n.metadata as { interactableId?: string } | null)?.interactableId; if (id) return id; n = n.parent as TransformNode | null; }
  return undefined;
}

/** Animate a node property smoothly (doors, drawers, lids). */
export function tween(node: TransformNode, prop: string, to: number | Vector3, seconds: number, scene: Scene): Promise<void> {
  return new Promise((res) => {
    const fps = 60;
    const type = typeof to === 'number' ? Animation.ANIMATIONTYPE_FLOAT : Animation.ANIMATIONTYPE_VECTOR3;
    const anim = new Animation(`tw_${prop}`, prop, fps, type, Animation.ANIMATIONLOOPMODE_CONSTANT);
    const from = prop.split('.').reduce((o: any, k) => o[k], node);
    anim.setKeys([{ frame: 0, value: typeof from === 'number' ? from : (from as Vector3).clone() }, { frame: fps * seconds, value: to }]);
    const ease = new CubicEase(); ease.setEasingMode(EasingFunction.EASINGMODE_EASEINOUT); anim.setEasingFunction(ease);
    scene.beginDirectAnimation(node, [anim], 0, fps * seconds, false, 1, () => res());
  });
}
