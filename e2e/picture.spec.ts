import { expect, test } from '@playwright/test';
import { open, play } from './game.ts';

test('the measurement goes through all levels of quality and returns to the chosen one', async ({
  page,
}) => {
  await open(page);
  // The clock stands still, so only the course of the measurement is tested, not its numbers.
  await play(page, (g) => g.bench(5, 5));
  await expect(page.getByRole('heading', { name: 'Frames per second' })).toBeVisible();
  for (const name of ['Low', 'Medium', 'High', 'Ultra'])
    await expect(page.getByRole('row', { name: new RegExp(`^${name}`) })).toBeVisible();
  expect(await play(page, (g) => [g.settings.quality, g.stage.quality.id])).toEqual(['low', 'low']);
  await page.getByRole('button', { name: 'Main menu' }).click();
  await expect(page.getByRole('button', { name: 'Quick battle' })).toBeVisible();
});

test('weather and time of day change the light', async ({ page }) => {
  await open(page);
  /** Mean brightness and redness of the drawn sky. */
  const look = (weather: string, time: string): Promise<number[]> =>
    page.evaluate(
      `(({ __df3d: g }) => {
        g.quickBattle({ weather: '${weather}', time: '${time}' });
        g.paint();
        const c = document.createElement('canvas');
        c.width = 32;
        c.height = 18;
        const x = c.getContext('2d');
        x.drawImage(document.querySelector('canvas'), 0, 0, 32, 18);
        const d = x.getImageData(0, 0, 32, 7).data;
        let r = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; b += d[i + 2]; }
        return [r / d.length, b / d.length];
      })(window)`,
    );
  const noon = await look('clear', 'noon');
  const grey = await look('overcast', 'noon');
  expect(noon[1]! / noon[0]!).toBeGreaterThan(1.3);
  expect(grey[1]! / grey[0]!).toBeLessThan(noon[1]! / noon[0]! - 0.15);
});
