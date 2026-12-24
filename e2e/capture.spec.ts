import { expect, test } from '@playwright/test';

test('a quick note saved from capture appears in All notes', async ({ page }) => {
  const text = `Smoke capture ${Date.now()}`;
  await page.goto('/#/notes');
  await page.getByRole('button', { name: 'Quick note' }).click();
  const panel = page.getByRole('dialog', { name: 'Quick Capture' });
  await expect(panel).toBeVisible();
  await panel.locator('[contenteditable="true"]').click();
  await page.keyboard.type(`${text} written by the end-to-end smoke test.`);
  await page.keyboard.press('Meta+Enter');

  // PRODUCT §4: a capture is saved with an empty title (AI fills it later; web mode has no key).
  const row = page.getByTestId('note-row').filter({ hasText: text });
  await expect(row).toHaveCount(1);
  await expect(row.getByRole('link', { name: 'Untitled note' })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'All notes' }),
  ).toContainText('301');
});
