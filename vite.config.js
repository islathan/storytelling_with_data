import { defineConfig } from 'vite';
import { swdRelay } from './scripts/vite-relay.mjs';

export default defineConfig({
  // Relative asset paths, so dist/ works from any folder.
  base: './',
  // Listen on the LAN too, so phones can reach the dev server ("Play together", relay below).
  server: { host: true },
  plugins: [swdRelay()],
  build: {
    // main.js uses top-level await to load the prepared data
    target: 'es2022',
    chunkSizeWarningLimit: 900, // three.js plus post-processing is one big chunk, on purpose
    rollupOptions: { input: { main: 'index.html', phone: 'phone.html' } },
  },
});
