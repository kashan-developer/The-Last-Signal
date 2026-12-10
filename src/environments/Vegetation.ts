import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, PBRMaterial, Quaternion, Texture, Vector3, VertexData, type Scene } from '@babylonjs/core';
import { rng } from '../utils/math';
import type { Materials } from '../rendering/Materials';

/**
 * Optimised conifers for mobile. Poly Haven's scanned pine/fir models are 80 MB – 1 GB each, so trees
 * are generated here: a tapered trunk with the CC0 `bark_brown_02` PBR texture plus layered branch
 * cards using a procedurally painted needle texture (alpha-tested). Each prototype is drawn with thin
 * instances, so a forest of several hundred trees costs a handful of draw calls.
 * Documented as a replaceable placeholder in docs/ASSET_LICENSES.md.
 */
export class Vegetation {
  private needleTex: Texture | null = null;
  /** world positions of the trees planted by the last forest() call (for colliders) */
  planted: { x: number; y: number; z: number }[] = [];
  constructor(private scene: Scene, private mats: Materials) {}

  private needleTexture(): Texture {
    if (this.needleTex) return this.needleTex;
    const S = 512;
    const dt = new DynamicTexture('needles', { width: S, height: S }, this.scene, true);
    const ctx = dt.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, S, S);
    const r = rng(77);
    // a fir branch seen from above: central twig + side twigs + thousands of needles
    const twig = (x0: number, y0: number, x1: number, y1: number, w: number, needleLen: number, density: number) => {
      ctx.strokeStyle = '#3b2a1c'; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      const L = Math.hypot(x1 - x0, y1 - y0); const n = Math.floor(L * density);
      for (let i = 0; i < n; i++) {
        const t = i / n; const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        const ang = Math.atan2(y1 - y0, x1 - x0);
        for (const side of [-1, 1]) {
          const a = ang + side * (0.9 + r() * 0.5); const len = needleLen * (0.6 + r() * 0.5) * (1 - t * 0.4);
          const g = 60 + Math.floor(r() * 50), rr = 22 + Math.floor(r() * 20), b = 26 + Math.floor(r() * 18);
          ctx.strokeStyle = `rgb(${rr},${g},${b})`; ctx.lineWidth = 1.6 + r();
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); ctx.stroke();
        }
      }
    };
    twig(S / 2, S - 4, S / 2, 20, 6, 26, 1.3);
    for (let k = 0; k < 9; k++) {
      const y = S - 60 - k * 48; const len = 170 * (1 - k / 11);
      twig(S / 2, y, S / 2 - len, y - len * 0.6, 3, 18, 1.1);
      twig(S / 2, y - 20, S / 2 + len, y - 20 - len * 0.6, 3, 18, 1.1);
    }
    dt.hasAlpha = true; dt.update();
    dt.wrapU = Texture.CLAMP_ADDRESSMODE; dt.wrapV = Texture.CLAMP_ADDRESSMODE;
    this.needleTex = dt;
    return dt;
  }

  /** Build one conifer prototype (trunk mesh + foliage mesh) at the origin. */
  conifer(seed: number, height = 14, dead = false): { trunk: Mesh; foliage: Mesh | null } {
    const r = rng(seed);
    const trunk = MeshBuilder.CreateCylinder(`trunk_${seed}`, { height, diameterTop: 0.05, diameterBottom: 0.38 + r() * 0.12, tessellation: 9 }, this.scene);
    trunk.position.y = height / 2; trunk.bakeCurrentTransformIntoVertices();
    trunk.material = this.mats.surface('bark', { uScale: 1, vScale: 5 });
    if (dead) return { trunk, foliage: null };

    // foliage: tiers of downward-angled branch cards around the trunk
    const positions: number[] = [], uvs: number[] = [], indices: number[] = [], normals: number[] = [];
    const tiers = 13 + Math.floor(r() * 4);
    for (let t = 0; t < tiers; t++) {
      const f = t / tiers; // 0 bottom .. 1 top
      const y = height * (0.22 + f * 0.76);
      const len = (1 - f) * (2.9 + r() * 0.6) + 0.35;
      const cards = Math.max(3, Math.round(7 - f * 3));
      for (let c = 0; c < cards; c++) {
        const a = (c / cards) * Math.PI * 2 + r() * 0.6 + t * 0.7;
        const droop = 0.35 + r() * 0.25 + f * 0.1;
        const w = len * 0.75;
        const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
        const side = new Vector3(-dir.z, 0, dir.x);
        const base = new Vector3(0, y, 0);
        const tip = base.add(dir.scale(len)).add(new Vector3(0, -len * droop, 0));
        const p = [base.add(side.scale(w * 0.18)), base.subtract(side.scale(w * 0.18)), tip.subtract(side.scale(w * 0.5)), tip.add(side.scale(w * 0.5))];
        const i0 = positions.length / 3;
        p.forEach((v) => positions.push(v.x, v.y, v.z));
        uvs.push(0.62, 0, 0.38, 0, 0, 1, 1, 1);
        indices.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      }
    }
    VertexData.ComputeNormals(positions, indices, normals);
    // bias normals upward for softer, volumetric-looking lighting on cards
    for (let i = 0; i < normals.length; i += 3) { normals[i + 1] = Math.abs(normals[i + 1]) + 0.6; const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]); normals[i] /= l; normals[i + 1] /= l; normals[i + 2] /= l; }
    const vd = new VertexData(); vd.positions = positions; vd.uvs = uvs; vd.indices = indices; vd.normals = normals;
    const foliage = new Mesh(`foliage_${seed}`, this.scene); vd.applyToMesh(foliage);
    foliage.material = this.foliageMaterial();
    return { trunk, foliage };
  }

  private foliageMat: PBRMaterial | null = null;
  foliageMaterial(): PBRMaterial {
    if (this.foliageMat) return this.foliageMat;
    const m = new PBRMaterial('foliage', this.scene);
    m.albedoTexture = this.needleTexture();
    m.albedoTexture.hasAlpha = true;
    m.useAlphaFromAlbedoTexture = true;
    m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST; m.alphaCutOff = 0.45;
    m.backFaceCulling = false; m.twoSidedLighting = true;
    m.metallic = 0; m.roughness = 0.95; m.albedoColor = new Color3(0.42, 0.55, 0.42); m.environmentIntensity = 0.35; m.specularIntensity = 0.2;
    m.subSurface.isTranslucencyEnabled = true; m.subSurface.translucencyIntensity = 0.4;
    m.maxSimultaneousLights = 6;
    this.foliageMat = m;
    return m;
  }

  /**
   * Plant a forest: positions are produced by `sample` (returns null to reject) and split across
   * several tree prototypes drawn with thin instances.
   */
  forest(count: number, sample: (r: () => number) => { x: number; y: number; z: number } | null, opts: { seed?: number; prototypes?: number; deadRatio?: number; minScale?: number; maxScale?: number } = {}): Mesh[] {
    const r = rng(opts.seed ?? 1);
    const P = opts.prototypes ?? 3;
    const protos = Array.from({ length: P }, (_, i) => this.conifer(100 + i * 13, 12 + i * 3));
    const dead = this.conifer(999, 11, true);
    const buckets: Matrix[][] = protos.map(() => []); const deadBucket: Matrix[] = [];
    let tries = 0, placed = 0;
    this.planted = [];
    while (placed < count && tries < count * 20) {
      tries++;
      const p = sample(r); if (!p) continue;
      const s = (opts.minScale ?? 0.75) + r() * ((opts.maxScale ?? 1.25) - (opts.minScale ?? 0.75));
      const m = Matrix.Compose(new Vector3(s, s * (0.9 + r() * 0.25), s), Quaternion.RotationAxis(Vector3.Up(), r() * Math.PI * 2), new Vector3(p.x, p.y - 0.2, p.z));
      if (r() < (opts.deadRatio ?? 0.06)) deadBucket.push(m); else buckets[Math.floor(r() * P)].push(m);
      this.planted.push(p);
      placed++;
    }
    const out: Mesh[] = [];
    const apply = (mesh: Mesh | null, mats: Matrix[]) => {
      if (!mesh) return;
      if (!mats.length) { mesh.dispose(); return; }
      const buf = new Float32Array(mats.length * 16); mats.forEach((m, i) => m.copyToArray(buf, i * 16));
      mesh.thinInstanceSetBuffer('matrix', buf, 16, true); mesh.thinInstanceRefreshBoundingInfo(false);
      mesh.isPickable = false; mesh.receiveShadows = true; out.push(mesh);
    };
    protos.forEach((p, i) => { apply(p.trunk, buckets[i]); apply(p.foliage, buckets[i]); });
    apply(dead.trunk, deadBucket);
    return out;
  }

  /** Invisible cylinder colliders for trees near walkable areas. */
  static treeColliders(scene: Scene, pts: { x: number; y: number; z: number }[]): Mesh[] {
    return pts.map((p, i) => {
      const c = MeshBuilder.CreateCylinder(`treecol_${i}`, { height: 4, diameter: 0.6, tessellation: 6 }, scene);
      c.position.set(p.x, p.y + 2, p.z); c.isVisible = false; c.checkCollisions = true; c.isPickable = false;
      return c;
    });
  }
}
