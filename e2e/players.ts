import type { Browser, BrowserContextOptions, Page } from '@playwright/test';
import { open, ready, type TestOnline } from './game.ts';

/** A player of his own, whose battle runs in real time but is not drawn. */
export async function player(
  browser: Browser,
  address: string,
  locale: string,
  device: BrowserContextOptions = {},
): Promise<Page> {
  const context = await browser.newContext({ locale, ...device });
  const page = await context.newPage();
  await open(page, address);
  await letRun(page);
  return page;
}

export async function reload(page: Page): Promise<void> {
  await page.reload();
  await ready(page, ['menu', 'flying', 'paused']);
  await letRun(page);
}

export const letRun = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const g = (window as unknown as { __df3d: TestOnline }).__df3d;
    let last = performance.now();
    setInterval(() => {
      const now = performance.now();
      const dt = Math.min(1, (now - last) / 1000);
      last = now;
      if (g.session?.online) g.run(dt);
    }, 25);
  });

export const ask = <T>(page: Page, script: (game: TestOnline) => T): Promise<T> =>
  page.evaluate(`(${script.toString()})(window.__df3d)`) as Promise<T>;

/** Without a click the mouse may stay with the browser, and the game offers the controls. */
export async function take(p: Page): Promise<void> {
  await p.waitForTimeout(600);
  if ((await ask(p, (g) => g.phase)) === 'paused')
    await p.getByRole('button', { name: /Take the controls|Převzít řízení/ }).click();
}

/** Points the nose at the other player all the time, and pulls the trigger when he is near. */
export const chase = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const g = (window as unknown as { __df3d: TestOnline }).__df3d;
    // With the finger where there is a button for it.
    const trigger = document.querySelector('.touch:not([hidden]) .fire');
    const press = (down: boolean): boolean =>
      trigger
        ? trigger.dispatchEvent(
            new PointerEvent(down ? 'pointerdown' : 'pointerup', { pointerId: 9, bubbles: true }),
          )
        : window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'Space' }));
    setInterval(() => {
      const own = g.player()?.plane;
      const other = g.session.views().find((v) => v.plane.id !== g.session.playerId)?.plane;
      if (!own || !other || other.status !== 'flying') return;
      const [p, q, v, w] = [
        own.flight.position,
        other.flight.position,
        own.flight.velocity,
        other.flight.velocity,
      ];
      const away = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
      press(away < 320);
      const time = away / 700;
      const x = q.x - p.x + (w.x - v.x) * time;
      const y = q.y - p.y + (w.y - v.y) * time;
      const z = q.z - p.z + (w.z - v.z) * time;
      const yaw = -Math.atan2(x, -z) / 2;
      const pitch = Math.atan2(y, Math.hypot(x, z)) / 2;
      g.aim.reset({
        x: Math.cos(yaw) * Math.sin(pitch),
        y: Math.sin(yaw) * Math.cos(pitch),
        z: -Math.sin(yaw) * Math.sin(pitch),
        w: Math.cos(yaw) * Math.cos(pitch),
      });
    }, 25);
  });
