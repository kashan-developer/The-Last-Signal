import { Mesh, VertexData, type Scene, type Material, Vector3 } from '@babylonjs/core';
import { distToPolyline, makeNoise2D, smoothstep } from '../utils/math';

export interface TerrainOptions {
  size: number; // metres (square)
  resolution: number; // vertices per side
  seed: number;
  amplitude: number;
  frequency: number;
  center?: [number, number];
  /** polylines along which the terrain is flattened to `height(t)` (roads, paths, building pads) */
  flatten?: { pts: [number, number][]; width: number; falloff: number; height?: number | ((x: number, z: number) => number) }[];
  /** rim mountains rising toward the edges */
  rim?: { start: number; height: number };
  baseHeight?: (x: number, z: number) => number;
}

/** Height-field terrain with an analytic height function shared by placement code and the mesh. */
export class Terrain {
  mesh!: Mesh;
  private noise;
  constructor(private o: TerrainOptions) { this.noise = makeNoise2D(o.seed); }

  rawHeight(x: number, z: number): number {
    const o = this.o;
    let h = (o.baseHeight?.(x, z) ?? 0) + this.noise.fbm(x * o.frequency, z * o.frequency, 5) * o.amplitude;
    h += this.noise.fbm(x * o.frequency * 6, z * o.frequency * 6, 2) * o.amplitude * 0.08;
    if (o.rim) {
      const [cx, cz] = o.center ?? [0, 0];
      const r = Math.max(Math.abs(x - cx), Math.abs(z - cz)) / (o.size / 2);
      const k = smoothstep(o.rim.start, 1, r);
      h += k * k * o.rim.height * (0.7 + 0.6 * Math.abs(this.noise.fbm(x * 0.02, z * 0.02, 3)));
    }
    return h;
  }

  height(x: number, z: number): number {
    let h = this.rawHeight(x, z);
    for (const f of this.o.flatten ?? []) {
      const { d } = distToPolyline(x, z, f.pts);
      if (d > f.width / 2 + f.falloff) continue;
      const target = f.height === undefined ? this.pathHeight(x, z, f.pts) : typeof f.height === 'number' ? f.height : f.height(x, z);
      const k = 1 - smoothstep(f.width / 2, f.width / 2 + f.falloff, d);
      h = h * (1 - k) + target * k;
    }
    return h;
  }

  /** smoothed height along a path: sample raw terrain at the nearest point on the polyline */
  private pathHeight(x: number, z: number, pts: [number, number][]): number {
    const { t, seg } = distToPolyline(x, z, pts);
    const [ax, az] = pts[seg], [bx, bz] = pts[seg + 1];
    const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
    let s = 0; let n = 0;
    for (const o of [-3, 0, 3]) { s += this.rawHeight(px + o, pz + o); n++; }
    return s / n;
  }

  build(scene: Scene, material: Material, name = 'terrain'): Mesh {
    const { size, resolution: res } = this.o;
    const [cx, cz] = this.o.center ?? [0, 0];
    const positions: number[] = [], indices: number[] = [], uvs: number[] = [], normals: number[] = [];
    for (let j = 0; j <= res; j++) for (let i = 0; i <= res; i++) {
      const x = cx - size / 2 + (i / res) * size, z = cz - size / 2 + (j / res) * size;
      positions.push(x, this.height(x, z), z);
      uvs.push(x / 4, z / 4);
    }
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
      const a = j * (res + 1) + i, b = a + 1, c = a + res + 1, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
    VertexData.ComputeNormals(positions, indices, normals);
    const vd = new VertexData(); vd.positions = positions; vd.indices = indices; vd.normals = normals; vd.uvs = uvs;
    const mesh = new Mesh(name, scene); vd.applyToMesh(mesh, false);
    mesh.material = material; mesh.checkCollisions = true; mesh.receiveShadows = true; mesh.isPickable = true;
    mesh.metadata = { surface: 'grass' };
    mesh.freezeWorldMatrix();
    this.mesh = mesh;
    return mesh;
  }

  /** A strip mesh draped on the terrain along a polyline (roads, trails). */
  ribbon(scene: Scene, pts: [number, number][], width: number, material: Material, opts: { lift?: number; step?: number; name?: string; uvScale?: number; surface?: string } = {}): Mesh {
    const lift = opts.lift ?? 0.04, step = opts.step ?? 1.5;
    const samples: Vector3[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / step));
      for (let k = 0; k < n; k++) samples.push(new Vector3(ax + (bx - ax) * (k / n), 0, az + (bz - az) * (k / n)));
    }
    samples.push(new Vector3(pts[pts.length - 1][0], 0, pts[pts.length - 1][1]));
    const positions: number[] = [], uvs: number[] = [], indices: number[] = [], normals: number[] = [];
    let dist = 0; const across = 4;
    samples.forEach((p, i) => {
      const next = samples[Math.min(i + 1, samples.length - 1)], prev = samples[Math.max(i - 1, 0)];
      const dir = next.subtract(prev); dir.y = 0; dir.normalize();
      const side = new Vector3(dir.z, 0, -dir.x);
      if (i > 0) dist += Vector3.Distance(p, samples[i - 1]);
      for (let a = 0; a <= across; a++) {
        const s = (a / across - 0.5) * width;
        const x = p.x + side.x * s, z = p.z + side.z * s;
        positions.push(x, this.height(x, z) + lift, z);
        uvs.push((a / across) * width / (opts.uvScale ?? width), dist / (opts.uvScale ?? width));
      }
    });
    const row = across + 1;
    for (let i = 0; i < samples.length - 1; i++) for (let a = 0; a < across; a++) {
      const p0 = i * row + a, p1 = p0 + 1, p2 = p0 + row, p3 = p2 + 1;
      indices.push(p0, p2, p1, p1, p2, p3);
    }
    VertexData.ComputeNormals(positions, indices, normals);
    const vd = new VertexData(); vd.positions = positions; vd.indices = indices; vd.normals = normals; vd.uvs = uvs;
    const m = new Mesh(opts.name ?? 'ribbon', scene); vd.applyToMesh(m);
    m.material = material; m.receiveShadows = true; m.isPickable = true; m.metadata = { surface: opts.surface ?? 'concrete' };
    m.freezeWorldMatrix();
    return m;
  }
}
