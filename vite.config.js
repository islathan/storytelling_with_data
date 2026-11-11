import { defineConfig } from 'vite';
import { swdRelay } from './scripts/vite-relay.mjs';

export default defineConfig({
  // Listen on the LAN too, so the phone controller can reach the dev server (PLAN.md §0, §6).
  server: { host: true },
  plugins: [swdRelay()],
  build: {
    // main.js uses top-level await to load the prepared data
    target: 'es2022',
    rollupOptions: { input: { main: 'index.html', phone: 'phone.html' } },
  },
});
