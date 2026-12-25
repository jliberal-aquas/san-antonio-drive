import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

// Each run asks the system for a free port, so several test commands can run at the same time.
const FREE_PORT =
  "const s = require('node:net').createServer().listen(0, () => { console.log(s.address().port); s.close(); })";
process.env.GAME_PORT ??= execFileSync(process.execPath, ['-e', FREE_PORT], {
  encoding: 'utf8',
}).trim();
const port = Number(process.env.GAME_PORT);
const cache = resolve('.tmp/vite', String(port));
if (process.env.TEST_WORKER_INDEX === undefined) {
  process.on('exit', () => {
    try {
      rmSync(cache, { recursive: true, force: true, maxRetries: 5 });
    } catch {
      // Windows may still hold a file: a leftover in .tmp/ must not fail tests that passed.
    }
  });
}

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: `.tmp/test-results/${port}`,
  reporter: 'line',
  // Opening the game in high quality takes long when other programs keep the machine busy.
  timeout: 120_000,
  fullyParallel: true,
  // Each game takes 2.6 GB of the graphics card, and tools/verify runs three commands at once.
  // With two games per command, six of them left no memory and tests failed at random.
  workers: 1,
  use: {
    baseURL: `http://localhost:${port}`,
    channel: 'msedge',
    viewport: { width: 960, height: 540 },
    launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] },
  },
  webServer: {
    command: `npx vite --port ${port} --strictPort`,
    port,
    reuseExistingServer: false,
    env: { GAME_CACHE: cache },
  },
});
