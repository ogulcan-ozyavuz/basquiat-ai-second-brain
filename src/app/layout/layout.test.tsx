// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TooltipProvider } from '../../design';
import { AppFrame, NavItem } from './index';

afterEach(cleanup);

test('rail_navigation_keeps_button_and_link_names_when_labels_are_hidden', () => {
  render(
    <TooltipProvider>
      <style>{'.nt-rail-hide { display: none; }'}</style>
      <AppFrame
        sidebarCollapsed
        header={null}
        sidebar={
          <>
            <NavItem label="All notes" onClick={() => {}} />
            <NavItem label="Work" href="#/work" color="violet" />
          </>
        }
      >
        Note content
      </AppFrame>
    </TooltipProvider>,
  );
  expect(screen.getByRole('button', { name: 'All notes' })).toBeDefined();
  expect(screen.getByRole('link', { name: 'Work' })).toBeDefined();
});

test('effective_narrow_viewport_auto_collapses_without_changing_user_preference', () => {
  const originalWidth = window.innerWidth;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 800 });
  try {
    const { container, rerender } = render(
      <AppFrame sidebar={null} header={null}>
        Note content
      </AppFrame>,
    );
    expect(container.firstElementChild?.getAttribute('data-collapsed')).toBe('true');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1360 });
    fireEvent(window, new Event('resize'));
    expect(container.firstElementChild?.getAttribute('data-collapsed')).toBe('false');
    rerender(
      <AppFrame sidebarCollapsed sidebar={null} header={null}>
        Note content
      </AppFrame>,
    );
    expect(container.firstElementChild?.getAttribute('data-collapsed')).toBe('true');
  } finally {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth });
  }
});
