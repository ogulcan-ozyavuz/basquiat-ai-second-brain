import { expect, test } from '@playwright/test';
import { goTo, taskCard } from './nav';

test('a quick task with @ayse lands on the Team board only', async ({ page }) => {
  const title = `Send smoke deck ${Date.now()}`;
  await page.goto('/#/tasks');
  await page.getByRole('button', { name: 'Quick task' }).click();
  const panel = page.getByRole('dialog', { name: 'Quick Capture' });
  await panel.getByRole('combobox', { name: 'Task' }).fill(`${title} !high @ayse `);
  await expect(panel.getByText('Goes to Team board · Ayşe Kaya')).toBeVisible();
  await page.keyboard.press('Meta+Enter');

  await goTo(page, 'Team');
  await expect(taskCard(page, title)).toHaveCount(1);
  await expect(taskCard(page, title)).toContainText('AK');

  await goTo(page, 'My tasks');
  await expect(page.getByRole('region', { name: 'To do' }).locator('article').first()).toBeVisible();
  await expect(taskCard(page, title)).toHaveCount(0);
});
