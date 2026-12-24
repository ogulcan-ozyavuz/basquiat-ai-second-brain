// Run against the web-mode gallery server on port 1432.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
page.on('console', (message) => {
  if (['error', 'warning'].includes(message.type())) errors.push(message.text());
});

try {
  await page.goto('http://127.0.0.1:1432/#/dev/gallery');
  await page.evaluate(() => document.fonts.ready);

  const panelGeometry = await page.locator('.nt-right-panel').evaluate((panel) => {
    const content = panel.querySelector('.nt-right-panel-content');
    const folder = content.querySelector('.ds-tabs-folder');
    const body = folder.querySelector(':scope > .ds-tabpanel');
    return {
      available: content.clientHeight,
      folder: folder.getBoundingClientRect().height,
      scrollable: getComputedStyle(body).overflowY,
      header: folder.firstElementChild.getBoundingClientRect().height,
    };
  });
  assert.equal(panelGeometry.folder, panelGeometry.available, 'FolderTabs fills available panel height');
  assert.equal(panelGeometry.header, 48, 'FolderTabs header keeps its height');
  assert.equal(panelGeometry.scrollable, 'auto', 'FolderTabs owns internal scrolling');

  for (const variant of ['secondary', 'subtle', 'danger']) {
    const colors = await page.locator(`.ds-button.ds-${variant}:disabled`).evaluate((button) => {
      const token = document.createElement('span');
      token.style.backgroundColor = 'var(--color-pressed)';
      token.style.color = 'var(--color-fg-4)';
      document.body.append(token);
      const expected = getComputedStyle(token);
      const actual = getComputedStyle(button);
      const result = {
        background: actual.backgroundColor,
        expectedBackground: expected.backgroundColor,
        color: actual.color,
        expectedColor: expected.color,
      };
      token.remove();
      return result;
    });
    assert.equal(colors.background, colors.expectedBackground, `${variant}: disabled fill`);
    assert.equal(colors.color, colors.expectedColor, `${variant}: disabled text`);
  }
  await page.screenshot({ path: '/tmp/gallery-fix-1360.png' });

  await page.setViewportSize({ width: 1000, height: 640 });
  assert.equal(
    await page.locator('.nt-right-panel').evaluate((element) => getComputedStyle(element).position),
    'absolute',
    'Narrow panel is an overlay',
  );
  await page.screenshot({ path: '/tmp/gallery-fix-1000-overlay.png' });
  await page.keyboard.press('Escape');
  await page.screenshot({ path: '/tmp/gallery-fix-1000.png' });

  await page.setViewportSize({ width: 800, height: 640 });
  await page.waitForFunction(() => {
    const frame = document.querySelector('.nt-frame');
    return (
      frame.dataset.collapsed === 'true' &&
      document.querySelector('.nt-sidebar-slot').getBoundingClientRect().width === 72
    );
  });
  const geometry = await page.evaluate(() => {
    const center = document.querySelector('.nt-center');
    const style = getComputedStyle(center);
    return {
      frameWidth: document.querySelector('.nt-frame').getBoundingClientRect().width,
      documentWidth: document.documentElement.scrollWidth,
      readableWidth: center.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
    };
  });
  assert.equal(geometry.frameWidth, 800, 'No native minimum imposed in CSS pixels');
  assert.equal(geometry.documentWidth, 800, 'No horizontal page overflow at effective zoom width');
  assert.ok(geometry.readableWidth >= 520, 'Center keeps minimum readable width');
  for (const label of ['All notes', 'My tasks', 'Team', 'Graph', 'Personal', 'Work', 'Ideas', 'Nuvio']) {
    assert.equal(
      await page
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('button', { name: label, exact: true })
        .count(),
      1,
      `Rail action named ${label}`,
    );
  }
  await page.screenshot({ path: '/tmp/gallery-fix-800.png' });

  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const selector of ['.ds-spinner', '.ds-shimmer', '.ds-shimmer-text']) {
    assert.equal(
      await page
        .locator(selector)
        .first()
        .evaluate((element) => getComputedStyle(element).animationName),
      'none',
      `${selector}: no reduced-motion animation`,
    );
  }
  const activity = await page.locator('.ds-activity > div').evaluate((element) => {
    const style = getComputedStyle(element);
    return { name: style.animationName, duration: style.animationDuration, transform: style.transform };
  });
  assert.deepEqual(activity, { name: 'ds-pulse', duration: '1.6s', transform: 'none' });
  assert.deepEqual(errors, [], 'No browser errors or warnings');
  console.log(JSON.stringify({ panelGeometry, geometry, activity, errors, result: 'PASS' }, null, 2));
} finally {
  await browser.close();
}
