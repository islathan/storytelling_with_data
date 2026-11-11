import { defineConfig } from 'vite';

export default defineConfig({
  // Listen on the LAN too, so the phone controller can reach the dev server (PLAN.md §0, §6).
  server: { host: true },
  // main.js uses top-level await to load the prepared data
  build: { target: 'es2022' },
});
