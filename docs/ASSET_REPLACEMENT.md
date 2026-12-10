# Replacing assets

All asset references are centralised — gameplay code uses **keys**, never file paths.

| What | Config | Notes |
|---|---|---|
| 3D models | `src/config/assets.ts` → `MODELS` | glTF/GLB path per key. Keep real-world scale (metres) and Y-up; colliders are auto-fitted. |
| Surface textures | `TEXTURES` | `diff` (sRGB), `nor` (OpenGL normal), `arm` (AO/Rough/Metal packed). |
| HDRIs | `ENVIRONMENTS` | `.hdr` equirect; 1k is enough for lighting. |
| Sounds & music | `src/config/audio.json` | key → file, bus, loop, volume, spatial, variations. |
| Voice lines | `public/assets/audio/dialogue/<voice>.mp3` + add the id to `voice-manifest.json` | dialogue lines already carry `voice` ids. |
| Branding | `src/config/branding.ts`, `public/assets/images/branding/` | |

Workflow: drop the new file under `public/assets/...`, update the key's path, run `npm run dev` and preview it in the
**dev Asset Manager** (`/dev/asset-manager.html`), then add its licence to docs/ASSET_LICENSES.md (or extend
`scripts/fetch-assets.mjs` so the manifest stays generated). Only use assets you have a licence for.
