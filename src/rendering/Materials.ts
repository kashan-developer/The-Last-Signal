import { Color3, PBRMaterial, Texture, type Scene, DynamicTexture, StandardMaterial } from '@babylonjs/core';
import { TEXTURES, type TextureKey } from '../config/assets';

export interface SurfaceOptions { uScale?: number; vScale?: number; tint?: Color3; roughness?: number; wet?: number; metallic?: number; emissive?: Color3; name?: string; normalStrength?: number; }

/**
 * PBR material factory for tiling surfaces. Uses Poly Haven maps:
 *  diff (base colour), nor_gl (OpenGL normal), arm (R=AO, G=roughness, B=metal).
 * `wet` lowers roughness and darkens albedo for rain-soaked surfaces.
 */
export class Materials {
  private cache = new Map<string, PBRMaterial>();
  private texCache = new Map<string, Texture>();
  lowTextures = false;
  constructor(private scene: Scene) {}

  private tex(url: string, u: number, v: number, srgb = true): Texture {
    const key = `${url}|${u}|${v}`;
    let t = this.texCache.get(key);
    if (!t) {
      t = new Texture(url, this.scene, { noMipmap: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE, gammaSpace: srgb });
      t.uScale = u; t.vScale = v; t.anisotropicFilteringLevel = this.lowTextures ? 1 : 8;
      this.texCache.set(key, t);
    }
    return t;
  }

  surface(key: TextureKey, o: SurfaceOptions = {}): PBRMaterial {
    const u = o.uScale ?? 1, v = o.vScale ?? u;
    const id = o.name ?? `${key}|${u}|${v}|${o.tint?.toHexString() ?? ''}|${o.wet ?? 0}|${o.roughness ?? ''}|${o.metallic ?? ''}`;
    const hit = this.cache.get(id); if (hit) return hit;
    const t = TEXTURES[key];
    const m = new PBRMaterial(`mat_${key}`, this.scene);
    m.albedoTexture = this.tex(t.diff, u, v);
    if (!this.lowTextures) {
      m.bumpTexture = this.tex(t.nor, u, v, false);
      m.bumpTexture.level = o.normalStrength ?? 1;
      m.invertNormalMapY = true;
    }
    m.metallicTexture = this.tex(t.arm, u, v, false);
    m.useAmbientOcclusionFromMetallicTextureRed = true;
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useMetallnessFromMetallicTextureBlue = true;
    m.metallic = o.metallic ?? 1; // multiplied by texture blue channel
    m.roughness = o.roughness ?? 1; // multiplied by texture green channel
    const wet = o.wet ?? 0;
    if (o.tint) m.albedoColor = o.tint; else m.albedoColor = new Color3(1, 1, 1);
    if (wet > 0) {
      m.albedoColor = m.albedoColor.scale(1 - wet * 0.35);
      m.roughness = (o.roughness ?? 1) * (1 - wet * 0.55);
      m.environmentIntensity = 1 + wet * 0.6;
    }
    if (o.emissive) m.emissiveColor = o.emissive;
    m.maxSimultaneousLights = 8;
    this.cache.set(id, m);
    return m;
  }

  /** Simple non-textured PBR (glass, paint, plastics, emissive panels). */
  plain(name: string, albedo: Color3, roughness = 0.5, metallic = 0, opts: { alpha?: number; emissive?: Color3; clearCoat?: boolean } = {}): PBRMaterial {
    const id = `plain|${name}`;
    const hit = this.cache.get(id); if (hit) return hit;
    const m = new PBRMaterial(name, this.scene);
    m.albedoColor = albedo; m.roughness = roughness; m.metallic = metallic;
    if (opts.alpha !== undefined) { m.alpha = opts.alpha; m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND; }
    if (opts.emissive) m.emissiveColor = opts.emissive;
    if (opts.clearCoat) { m.clearCoat.isEnabled = true; m.clearCoat.intensity = 0.9; m.clearCoat.roughness = 0.08; }
    m.maxSimultaneousLights = 8;
    this.cache.set(id, m);
    return m;
  }

  /** Emissive screen / label material drawn from a canvas (terminals, signs, monitors). */
  screen(name: string, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, w = 512, h = 320, glow = 1): { mat: StandardMaterial; tex: DynamicTexture; redraw: (fn?: typeof draw) => void } {
    const tex = new DynamicTexture(`${name}_tex`, { width: w, height: h }, this.scene, true);
    const mat = new StandardMaterial(name, this.scene);
    // StandardMaterial ADDS emissiveColor to the emissive texture, so brightness goes through tex.level.
    tex.level = glow; mat.disableLighting = true; mat.emissiveTexture = tex; mat.diffuseColor = Color3.Black(); mat.emissiveColor = Color3.Black(); mat.specularColor = Color3.Black();
    const redraw = (fn = draw) => { const ctx = tex.getContext() as unknown as CanvasRenderingContext2D; fn(ctx, w, h); tex.update(); };
    redraw();
    return { mat, tex, redraw };
  }

  disposeAll(): void { this.cache.forEach((m) => m.dispose()); this.texCache.forEach((t) => t.dispose()); this.cache.clear(); this.texCache.clear(); }
}
