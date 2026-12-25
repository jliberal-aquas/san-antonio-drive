import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { expect, test } from '@playwright/test';

const TAKEN = 5173;
const OWN = 5317;

test('the start command gives an address where the game opens, whatever runs on 5173', async ({
  page,
}, { outputDir }) => {
  // Another program on the usual port. If a real one is already there, it does the same job.
  const other = createServer((_, response) => response.end('another program'));
  await new Promise<void>((done) => {
    other.once('error', () => done()).listen(TAKEN, '127.0.0.1', done);
  });
  const game = spawn(process.execPath, ['node_modules/vite/bin/vite.js'], {
    env: { ...process.env, GAME_CACHE: `${outputDir}/vite`, NO_COLOR: '1' },
  });
  try {
    let printed = '';
    game.stdout.on('data', (data) => (printed += data));
    await expect.poll(() => printed, { timeout: 60_000 }).toContain('Local:');
    const address = printed.match(/Local:\s+(\S+)/)![1];
    const { hostname, port } = new URL(address);
    // «localhost» names two addresses, and another program can answer on one of them.
    expect(hostname).toBe('127.0.0.1');
    // The next ones serve when the game is already open.
    expect(Number(port)).toBeGreaterThanOrEqual(OWN);
    expect(Number(port)).toBeLessThan(OWN + 10);
    await page.goto(address);
    await expect(page.getByRole('heading', { name: 'San Antonio Drive' })).toBeVisible();
  } finally {
    game.kill();
    other.close();
  }
});
