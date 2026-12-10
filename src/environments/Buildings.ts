import { Color3, Mesh, MeshBuilder, TransformNode, Vector3, VertexData, type Material, type Scene } from '@babylonjs/core';
import type { Materials } from '../rendering/Materials';
import type { TextureKey } from '../config/assets';

export type Side = 'n' | 's' | 'e' | 'w';
export interface Opening { side: Side; offset: number; width: number; height: number; sill?: number; kind?: 'door' | 'window'; }
export interface BuildingSpec {
  name: string; x: number; z: number; y?: number; w: number; d: number; h: number; rotY?: number;
  wall: TextureKey; wallTint?: Color3; interiorWall?: TextureKey; floor?: TextureKey; ceiling?: TextureKey | null; roof?: 'gable' | 'flat' | 'none'; roofMat?: TextureKey;
  openings?: Opening[]; thickness?: number; surface?: string; wallUv?: number; foundation?: number;
}
export interface BuildingResult { root: TransformNode; doorways: { side: Side; pos: Vector3; rotY: number; width: number; height: number }[]; interiorCenter: Vector3; }

/**
 * Builds architecture from textured wall segments with real door and window openings (so the player
 * can walk inside), floors, ceilings and gable/flat roofs. All walls collide; glass panes are added
 * to windows. Coordinates: building local +z = north.
 */
export class Buildings {
  constructor(private scene: Scene, private mats: Materials) {}

  private box(name: string, parent: TransformNode, w: number, h: number, d: number, pos: Vector3, mat: Material, collide = true, uv = 1.5): Mesh {
    const faceUV = undefined;
    const m = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d, faceUV, wrap: true }, this.scene);
    // world-scaled UVs so textures don't stretch
    const uvs = m.getVerticesData('uv')!; const pos2 = m.getVerticesData('position')!; const nrm = m.getVerticesData('normal')!;
    for (let i = 0; i < uvs.length / 2; i++) {
      const x = pos2[i * 3] + pos.x, y = pos2[i * 3 + 1] + pos.y, z = pos2[i * 3 + 2] + pos.z;
      const nx = Math.abs(nrm[i * 3]), ny = Math.abs(nrm[i * 3 + 1]);
      if (ny > 0.5) { uvs[i * 2] = x / uv; uvs[i * 2 + 1] = z / uv; } else if (nx > 0.5) { uvs[i * 2] = z / uv; uvs[i * 2 + 1] = y / uv; } else { uvs[i * 2] = x / uv; uvs[i * 2 + 1] = y / uv; }
    }
    m.setVerticesData('uv', uvs);
    m.parent = parent; m.position.copyFrom(pos); m.material = mat;
    m.checkCollisions = collide; m.receiveShadows = true; m.isPickable = true;
    return m;
  }

  build(s: BuildingSpec): BuildingResult {
    const root = new TransformNode(s.name, this.scene);
    root.position.set(s.x, s.y ?? 0, s.z); root.rotation.y = s.rotY ?? 0;
    const t = s.thickness ?? 0.18;
    const outer = this.mats.surface(s.wall, { uScale: 1, tint: s.wallTint });
    const inner = s.interiorWall ? this.mats.surface(s.interiorWall, {}) : outer;
    const uv = s.wallUv ?? 2;
    const glass = this.mats.plain('glass', new Color3(0.05, 0.07, 0.08), 0.05, 0.1, { alpha: 0.35 });
    const doorways: BuildingResult['doorways'] = [];
    const sides: Record<Side, { len: number; center: Vector3; rot: number }> = {
      n: { len: s.w, center: new Vector3(0, 0, s.d / 2), rot: 0 },
      s: { len: s.w, center: new Vector3(0, 0, -s.d / 2), rot: Math.PI },
      e: { len: s.d, center: new Vector3(s.w / 2, 0, 0), rot: Math.PI / 2 },
      w: { len: s.d, center: new Vector3(-s.w / 2, 0, 0), rot: -Math.PI / 2 },
    };
    for (const side of Object.keys(sides) as Side[]) {
      const sd = sides[side];
      const ops = (s.openings ?? []).filter((o) => o.side === side).sort((a, b) => a.offset - b.offset);
      const wallNode = new TransformNode(`${s.name}_${side}`, this.scene);
      wallNode.parent = root; wallNode.position.copyFrom(sd.center); wallNode.rotation.y = sd.rot;
      const L = side === 'n' || side === 's' ? sd.len + t : sd.len - t; // corners overlap on n/s walls
      let cursor = -L / 2;
      const seg = (from: number, to: number, y0: number, y1: number, tag: string) => {
        if (to - from < 0.01 || y1 - y0 < 0.01) return;
        // outer & inner shells share one collider box; inner face uses interior material via second thin box
        this.box(`${s.name}_${side}_${tag}`, wallNode, to - from, y1 - y0, t, new Vector3((from + to) / 2, y0 + (y1 - y0) / 2, 0), outer, true, uv);
        if (inner !== outer) this.box(`${s.name}_${side}_${tag}_in`, wallNode, to - from, y1 - y0, 0.01, new Vector3((from + to) / 2, y0 + (y1 - y0) / 2, -t / 2 - 0.006), inner, false, uv);
      };
      ops.forEach((o, i) => {
        const a = o.offset - o.width / 2, b = o.offset + o.width / 2;
        seg(cursor, a, 0, s.h, `p${i}`);
        const sill = o.kind === 'window' ? (o.sill ?? 0.9) : 0;
        if (sill > 0) seg(a, b, 0, sill, `sill${i}`);
        seg(a, b, sill + o.height, s.h, `lintel${i}`);
        if (o.kind === 'window') {
          const pane = MeshBuilder.CreatePlane(`${s.name}_glass_${side}${i}`, { width: o.width, height: o.height, sideOrientation: Mesh.DOUBLESIDE }, this.scene);
          pane.parent = wallNode; pane.position.set(o.offset, sill + o.height / 2, 0); pane.material = glass; pane.checkCollisions = true; pane.isPickable = false;
          // frame
          const frameMat = this.mats.surface('cabinetWood', {});
          for (const [fw, fh, fx, fy] of [[o.width + 0.1, 0.08, o.offset, sill], [o.width + 0.1, 0.08, o.offset, sill + o.height], [0.08, o.height, a, sill + o.height / 2], [0.08, o.height, b, sill + o.height / 2]] as const)
            this.box(`${s.name}_frame`, wallNode, fw, fh, t + 0.04, new Vector3(fx, fy, 0), frameMat, false);
        } else {
          const local = new Vector3(o.offset, 0, 0);
          const world = Vector3.TransformCoordinates(local, wallNode.computeWorldMatrix(true));
          doorways.push({ side, pos: world, rotY: (s.rotY ?? 0) + sd.rot, width: o.width, height: o.height });
        }
        cursor = b;
      });
      seg(cursor, L / 2, 0, s.h, 'end');
    }
    // floor & foundation
    const floorMat = this.mats.surface(s.floor ?? 'floorPlanks', {});
    const fl = this.box(`${s.name}_floor`, root, s.w, 0.12, s.d, new Vector3(0, -0.06 + 0.005, 0), floorMat, true, 2.5);
    fl.metadata = { surface: s.surface ?? 'wood' };
    if (s.foundation) this.box(`${s.name}_found`, root, s.w + 0.3, s.foundation, s.d + 0.3, new Vector3(0, -s.foundation / 2 - 0.04, 0), this.mats.surface('concreteWall', {}), true, 2);
    if (s.ceiling !== null) this.box(`${s.name}_ceil`, root, s.w, 0.1, s.d, new Vector3(0, s.h + 0.05, 0), this.mats.surface(s.ceiling ?? s.interiorWall ?? s.wall, {}), false, 2);
    // roof
    const roof = s.roof ?? 'gable';
    const roofMat = this.mats.surface(s.roofMat ?? 'roofTiles', {});
    if (roof === 'flat') this.box(`${s.name}_roof`, root, s.w + 0.4, 0.2, s.d + 0.4, new Vector3(0, s.h + 0.2, 0), roofMat, true, 2);
    if (roof === 'gable') this.gable(root, s, roofMat, outer);
    return { root, doorways, interiorCenter: Vector3.TransformCoordinates(new Vector3(0, 0, 0), root.computeWorldMatrix(true)) };
  }

  private gable(root: TransformNode, s: BuildingSpec, roofMat: Material, wallMat: Material) {
    const rise = Math.min(2.2, s.w * 0.38), over = 0.35;
    const half = s.w / 2 + over, slopeLen = Math.hypot(half, rise), ang = Math.atan2(rise, half);
    for (const dir of [-1, 1]) {
      const p = MeshBuilder.CreateBox(`${s.name}_roof${dir}`, { width: slopeLen, height: 0.12, depth: s.d + over * 2 }, this.scene);
      p.parent = root; p.position.set(dir * half / 2, s.h + rise / 2 + 0.08, 0); p.rotation.z = dir * -ang;
      p.material = roofMat; p.receiveShadows = true; p.checkCollisions = false;
      const uvs = p.getVerticesData('uv')!; for (let i = 0; i < uvs.length; i++) uvs[i] *= i % 2 === 0 ? slopeLen / 2 : (s.d + over * 2) / 2; p.setVerticesData('uv', uvs);
    }
    // gable triangles
    for (const zSide of [-1, 1]) {
      const positions = [-s.w / 2, 0, 0, s.w / 2, 0, 0, 0, rise, 0];
      const indices = zSide > 0 ? [0, 2, 1] : [0, 1, 2];
      const normals: number[] = []; VertexData.ComputeNormals(positions, indices, normals);
      const vd = new VertexData(); vd.positions = positions; vd.indices = indices; vd.normals = normals; vd.uvs = [0, 0, s.w / 2, 0, s.w / 4, rise / 2];
      const tri = new Mesh(`${s.name}_gable`, this.scene); vd.applyToMesh(tri);
      tri.parent = root; tri.position.set(0, s.h, zSide * s.d / 2); tri.material = wallMat; tri.receiveShadows = true;
      const backTri = tri.clone(`${s.name}_gable_back`); backTri.scaling.z = -1; backTri.position.z += -zSide * 0.01;
    }
  }

  /** Simple solid block (props like counters, crates, platforms) with box UVs. */
  block(name: string, size: [number, number, number], pos: Vector3, tex: TextureKey, opts: { rotY?: number; collide?: boolean; tint?: Color3; uv?: number; surface?: string; parent?: TransformNode } = {}): Mesh {
    const node = opts.parent ?? new TransformNode(`${name}_root`, this.scene);
    const m = this.box(name, node, size[0], size[1], size[2], opts.parent ? pos : Vector3.Zero(), this.mats.surface(tex, { tint: opts.tint }), opts.collide ?? true, opts.uv ?? 1.5);
    if (!opts.parent) { node.position.copyFrom(pos); node.rotation.y = opts.rotY ?? 0; }
    if (opts.surface) m.metadata = { surface: opts.surface };
    return m;
  }

  /** Stairs: visual steps + one invisible ramp collider so the player walks up smoothly. */
  stairs(name: string, from: Vector3, rise: number, run: number, width: number, rotY: number, tex: TextureKey): TransformNode {
    const root = new TransformNode(name, this.scene); root.position.copyFrom(from); root.rotation.y = rotY;
    const steps = Math.max(2, Math.round(rise / 0.18)); const mat = this.mats.surface(tex, {});
    for (let i = 0; i < steps; i++) {
      const h = (rise / steps) * (i + 1);
      const st = MeshBuilder.CreateBox(`${name}_s${i}`, { width, height: h, depth: run / steps }, this.scene);
      st.parent = root; st.position.set(0, h / 2, (run / steps) * (i + 0.5)); st.material = mat; st.receiveShadows = true; st.metadata = { surface: tex.includes('metal') ? 'metal' : 'concrete' };
    }
    const len = Math.hypot(rise, run);
    const ramp = MeshBuilder.CreateBox(`${name}_ramp`, { width, height: 0.1, depth: len }, this.scene);
    ramp.parent = root; ramp.position.set(0, rise / 2, run / 2); ramp.rotation.x = -Math.atan2(rise, run);
    ramp.isVisible = false; ramp.checkCollisions = true; ramp.isPickable = true; ramp.metadata = { surface: 'concrete' };
    return root;
  }
}
