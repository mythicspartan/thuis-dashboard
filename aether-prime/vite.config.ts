import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  build: { chunkSizeWarningLimit: 1500, modulePreload: false },
});
