import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths, so dist/ works from any folder (GitHub Pages, Netlify, a USB stick).
  base: './',
  build: {
    // main.js uses top-level await to load the prepared data
    target: 'es2022',
    chunkSizeWarningLimit: 900, // three.js plus post-processing is one big chunk, on purpose
  },
});
