# Performance (mobile)

Implemented: graphics presets (low/medium/high/ultra) auto-selected from device memory/cores/GPU tier; adaptive
render resolution; FPS limit; thin-instanced vegetation & ground cover; glTF containers instanced per chapter and
disposed between chapters; light LOD (only point lights near the player are enabled); shadows limited to
the moon (cascaded on high+) and the flashlight; textures downscaled to 512–1024 px (assets 60–70 MB total);
audio decoded on demand with instance caps; post-processing scaled by preset; pause rendering when backgrounded.

**Not yet measured on real devices.** In this development container rendering is CPU-emulated (SwiftShader, ~1 fps),
so no FPS figures exist. Before release: test on a low-end (≈3 GB RAM, Mali-G52 class) and mid-range device, watch
Android vitals, and adjust presets. Known heavy items: the Babylon bundle (≈1.7 MB gzip — switch to deep imports to
tree-shake), the forest counts on chapter 1, and PBR texture count per material.
