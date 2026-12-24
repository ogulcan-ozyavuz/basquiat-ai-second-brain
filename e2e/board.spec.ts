import { expect, test } from '@playwright/test';
import { goTo } from './nav';

test('dragging a card to another column moves it and the move is stored', async ({ page }) => {
  await page.goto('/#/tasks');
  const todo = page.getByRole('region', { name: 'To do' });
  const inProgress = page.getByRole('region', { name: 'In progress' });
  const source = todo.locator('article[aria-roledescription="task card"]').first();
  const title = (await source.getAttribute('aria-label'))!;
  await expect(inProgress.getByText(title)).toHaveCount(0);

  // Pointer drag the whole card: a 6px move starts it (DESIGN §12), then drop on the empty column.
  const from = (await source.boundingBox())!;
  const to = (await inProgress.getByText('Drop tasks here').boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 16 });
  await page.mouse.up();

  // The board re-renders from the database (no optimistic local order), so this already reflects the write.
  const moved = inProgress.locator('article[aria-roledescription="task card"]', { hasText: title });
  await expect(moved).toHaveCount(1);
  await expect(todo.getByText(title, { exact: true })).toHaveCount(0);

  // Web mode keeps the database in memory (PRODUCT §11.3), so a page reload would reseed it.
  // Instead, read the task back through a query that was never cached: the detail sheet.
  await moved.click({ position: { x: 24, y: 16 } });
  const sheet = page.getByRole('dialog', { name: 'Task details' });
  await expect(sheet.getByRole('button', { name: 'Status' })).toHaveText(/In progress/);
  await page.keyboard.press('Escape');

  // And after leaving and returning, the card is still in its new column.
  await goTo(page, 'All notes');
  await goTo(page, 'My tasks');
  await expect(inProgress.locator('article[aria-roledescription="task card"]', { hasText: title })).toHaveCount(1);
});
