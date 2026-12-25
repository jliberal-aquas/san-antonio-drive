import { defineConfig } from 'vite';

export default defineConfig({
  // Test runs happen side by side: each one gets its own cache, which is what Vite locks.
  cacheDir: process.env.GAME_CACHE ?? 'node_modules/.vite',
  // A port of its own, on one exact address: other programs often take 5173 on «localhost».
  // Work copies in .tmp/ are not the game: a change there must not reload the page.
  server: { host: '127.0.0.1', port: 5317, watch: { ignored: ['**/.tmp/**'] } },
  build: { target: 'es2023', chunkSizeWarningLimit: 2000 },
});
