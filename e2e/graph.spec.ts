import { expect, test, type Locator } from '@playwright/test';
import { goTo } from './nav';

/** Counts painted pixels in the graph canvas: an empty graph is fully transparent. */
async function paintedPixels(graph: Locator) {
  return graph.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    let painted = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) painted++;
    return painted;
  });
}

test('the note Graph tab and the global graph render nodes', async ({ page }) => {
  await page.goto('/#/notes');
  await page.getByRole('link', { name: /Nuvio pricing sync/ }).click();
  await page.getByRole('tab', { name: 'Graph' }).click();
  const local = page.getByRole('group', { name: /Knowledge graph/ });
  await expect(local.locator('canvas')).toBeVisible();
  await expect.poll(() => paintedPixels(local), { timeout: 10_000 }).toBeGreaterThan(500);

  await goTo(page, 'Graph');
  const global = page.getByRole('main').getByRole('group', { name: /Knowledge graph/ });
  await expect.poll(() => paintedPixels(global), { timeout: 10_000 }).toBeGreaterThan(2000);
});
