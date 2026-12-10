import {
  AbstractMesh, AssetContainer, LoadAssetContainerAsync, Matrix, Mesh, MeshBuilder, Quaternion, TransformNode, Vector3, type Scene, PBRMaterial,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { MODELS, MODEL_BASE_SCALE, type ModelKey } from '../config/assets';

export interface PlaceOptions {
  rotY?: number; scale?: number; collider?: boolean | 'box' | 'none'; name?: string; pickable?: boolean;
  /** clone meshes instead of instancing (needed when the copy animates or changes material) */
  unique?: boolean; shadow?: boolean; receiveShadows?: boolean; rot?: Vector3; colliderPad?: number;
}

/**
 * Loads glTF models once per chapter (AssetContainer) and places copies. Decorative copies use
 * GPU instances; `scatter` bakes a model into thin instances for vegetation (one draw per mesh).
 */
export class AssetLibrary {
  private containers = new Map<ModelKey, AssetContainer>();
  private failures = new Set<ModelKey>();
  shadowCasters: AbstractMesh[] = [];
  colliders: Mesh[] = [];
  private counter = 0;

  constructor(private scene: Scene) {}

  async preload(keys: ModelKey[], onProgress?: (f: number) => void): Promise<void> {
    let done = 0;
    const unique = [...new Set(keys)].filter((k) => !this.containers.has(k));
    await Promise.all(unique.map(async (k) => {
      try {
        const c = await LoadAssetContainerAsync(MODELS[k], this.scene);
        c.materials.forEach((m) => { if (m instanceof PBRMaterial) { m.maxSimultaneousLights = 8; } });
        this.containers.set(k, c);
      } catch (e) {
        this.failures.add(k);
        console.warn(`[assets] failed to load model ${k} (${MODELS[k]})`, e);
      }
      onProgress?.(++done / Math.max(1, unique.length));
    }));
  }

  has(key: ModelKey) { return this.containers.has(key); }
  get failed() { return [...this.failures]; }

  /** Bounding box size of a model at scale 1 (after glTF root transform). */
  size(key: ModelKey): Vector3 {
    const c = this.containers.get(key);
    if (!c) return new Vector3(1, 1, 1);
    const meshes = c.meshes.filter((m) => m.getTotalVertices() > 0);
    let min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity);
    c.meshes[0].computeWorldMatrix(true);
    for (const m of meshes) {
      m.computeWorldMatrix(true);
      const bb = m.getBoundingInfo().boundingBox;
      min = Vector3.Minimize(min, bb.minimumWorld); max = Vector3.Maximize(max, bb.maximumWorld);
    }
    return max.subtract(min).scale(MODEL_BASE_SCALE[key] ?? 1);
  }

  place(key: ModelKey, pos: Vector3, o: PlaceOptions = {}): TransformNode {
    const c = this.containers.get(key);
    const name = o.name ?? `${key}_${this.counter++}`;
    const root = new TransformNode(name, this.scene);
    root.position.copyFrom(pos);
    if (o.rot) root.rotation.copyFrom(o.rot); else root.rotation.y = o.rotY ?? 0;
    root.scaling.setAll((o.scale ?? 1) * (MODEL_BASE_SCALE[key] ?? 1));
    if (!c) { // fallback marker so missing assets are obvious but not game-breaking
      const box = MeshBuilder.CreateBox(`${name}_missing`, { size: 0.5 }, this.scene);
      box.parent = root; box.position.y = 0.25;
      return root;
    }
    const inst = c.instantiateModelsToScene((n) => `${name}_${n}`, false, { doNotInstantiate: !!o.unique });
    for (const r of inst.rootNodes) r.parent = root;
    const meshes = root.getChildMeshes(false);
    for (const m of meshes) {
      m.isPickable = !!o.pickable;
      m.checkCollisions = false;
      if (o.receiveShadows !== false && m instanceof Mesh) m.receiveShadows = true;
      if (o.shadow) this.shadowCasters.push(m);
      m.alwaysSelectAsActiveMesh = false;
    }
    if (o.collider !== false && o.collider !== 'none') this.addBoxCollider(root, o.colliderPad ?? 0);
    root.metadata = { model: key };
    return root;
  }

  /** Invisible box collider fitted to the node's world bounds (cheap collisions for complex meshes). */
  addBoxCollider(root: TransformNode, pad = 0): Mesh {
    root.computeWorldMatrix(true);
    const { min, max } = root.getHierarchyBoundingVectors(true);
    const size = max.subtract(min);
    const box = MeshBuilder.CreateBox(`${root.name}_col`, { width: size.x + pad, height: size.y, depth: size.z + pad }, this.scene);
    box.position = min.add(size.scale(0.5));
    box.isVisible = false; box.checkCollisions = true; box.isPickable = false;
    box.metadata = { collider: true };
    this.colliders.push(box);
    return box;
  }

  /**
   * Scatter a model as thin instances: transforms are baked into a private copy of each mesh,
   * then every placement becomes one matrix in a GPU buffer.
   */
  scatter(key: ModelKey, placements: { x: number; y: number; z: number; rotY: number; scale: number }[], o: { shadow?: boolean; name?: string } = {}): Mesh[] {
    const c = this.containers.get(key);
    if (!c || placements.length === 0) return [];
    const inst = c.instantiateModelsToScene((n) => `${o.name ?? key}_scatter_${n}`, false, { doNotInstantiate: true });
    const out: Mesh[] = [];
    const meshes = inst.rootNodes.flatMap((r) => r.getChildMeshes(false)).filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
    for (const m of meshes) {
      m.computeWorldMatrix(true);
      m.setParent(null);
      m.bakeCurrentTransformIntoVertices();
      m.isPickable = false; m.checkCollisions = false;
      const buf = new Float32Array(placements.length * 16);
      placements.forEach((p, i) => {
        Matrix.Compose(new Vector3(p.scale, p.scale, p.scale), Quaternion.RotationAxis(Vector3.Up(), p.rotY), new Vector3(p.x, p.y, p.z)).copyToArray(buf, i * 16);
      });
      m.thinInstanceSetBuffer('matrix', buf, 16, true);
      m.thinInstanceRefreshBoundingInfo(false);
      m.receiveShadows = true;
      if (o.shadow) this.shadowCasters.push(m);
      out.push(m);
    }
    inst.rootNodes.forEach((r) => r.dispose(true, false));
    return out;
  }

  dispose(): void { this.containers.forEach((c) => c.dispose()); this.containers.clear(); this.shadowCasters = []; this.colliders = []; }
}
