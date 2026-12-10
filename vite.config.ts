import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Production builds only include index.html. The developer asset manager (dev/asset-manager.html)
// is served by the dev server but is never part of `vite build` output.
export default defineConfig(({ mode }) => ({
  base: './',
  server: { host: true, port: 5173 },
  preview: { port: 4173 },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 4000,
    sourcemap: mode !== 'production',
    rollupOptions: {
      input: { main: resolve(__dirname, 'index.html') },
      output: {
        manualChunks(id) {
          if (id.includes('@babylonjs/loaders')) return 'babylon-loaders';
          if (id.includes('@babylonjs/core')) return 'babylon';
          if (id.includes('@capacitor')) return 'capacitor';
          return undefined;
        },
      },
    },
  },
  define: {
    __E2E__: JSON.stringify(mode === 'e2e'),
  },
}));
