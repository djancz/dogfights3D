// Takes pictures of the built game in a headless browser:
//   node tools/shoot.mjs <folder> <name>=<script> …
// Each script runs in the page with `game` at hand and its clock stopped: `game.run(3)` lets three
// seconds pass, then one frame is drawn.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { chromium } from '@playwright/test';

const [folder, ...shots] = process.argv.slice(2);
const port = Number(process.env.DF3D_SHOOT_PORT ?? 5191);
const [width, height] = (process.env.DF3D_SHOOT_SIZE ?? '960x540').split('x').map(Number);
mkdirSync(folder, { recursive: true });

// A server for playing may run next to this one, on a port of its own: Vite asks for the
// last flag then.
const server = spawn(
  'pnpm',
  [
    ...['--filter', '@df3d/web', 'exec', 'vite', 'preview'],
    ...['--port', String(port), '--strictPort', '--bypass-lock'],
  ],
  { stdio: 'ignore', detached: true },
);
const up = () =>
  fetch(`http://localhost:${port}`).then(
    (r) => r.ok,
    () => false,
  );
try {
  for (let i = 0; !(await up()); i++) {
    if (i > 60 || server.exitCode !== null) throw new Error('the preview server did not start');
    await new Promise((r) => setTimeout(r, 200));
  }
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const open = async () => {
    const page = await browser.newPage({ viewport: { width, height } });
    page.on('pageerror', (e) => console.log(e.message));
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type()) && !m.text().includes('GPU stall'))
        console.log(m.text());
    });
    await page.goto(`http://localhost:${port}/?test${process.env.DF3D_SHOOT_QUERY ?? ''}`);
    await page.waitForFunction(() => globalThis.__df3d?.phase === 'menu');
    return page;
  };
  const take = async (page, shot) => {
    const cut = shot.indexOf('=');
    const name = shot.slice(0, cut);
    const result = await page.evaluate(
      `(async (game) => { game.hold(); ${shot.slice(cut + 1)}; game.paint(); })(globalThis.__df3d)`,
    );
    await page.screenshot({ path: join(folder, `${name}.png`) });
    if (result !== undefined) console.log(name, JSON.stringify(result));
  };
  // Two pages at a time: software rendering keeps several cores busy per page.
  const queue = [...shots];
  await Promise.all(
    [0, 1].map(async () => {
      if (queue.length === 0) return;
      const page = await open();
      for (let s = queue.shift(); s; s = queue.shift()) await take(page, s);
    }),
  );
  await browser.close();
} finally {
  if (server.exitCode === null) process.kill(-server.pid);
}
