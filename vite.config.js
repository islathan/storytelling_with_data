import { defineConfig } from 'vite';

export default defineConfig({
  // main.js uses top-level await to load the prepared data
  build: { target: 'es2022' },
});
