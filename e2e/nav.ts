import type { Page } from '@playwright/test';

/** Sidebar navigation (DESIGN §6.2): items are buttons in "Main navigation"; Library rows come first. */
export function goTo(page: Page, item: 'All notes' | 'My tasks' | 'Team' | 'Graph') {
  return page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: item, exact: true })
    .first()
    .click();
}

export const taskCard = (page: Page, title: string) =>
  page.locator('article[aria-roledescription="task card"]', { hasText: title });
