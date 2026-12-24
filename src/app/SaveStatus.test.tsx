// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import { SaveStatus } from './SaveStatus';
import { emitUiEvent } from './uiEvents';
it('shows delayed saving and transient saved only for the routed note', () => {
  vi.useFakeTimers();
  const view = render(<SaveStatus noteId="current" />);
  act(() => emitUiEvent('basquiat:save-status', { noteId: 'other', status: 'saved' }));
  expect(screen.queryByText('Saved')).toBeNull();
  act(() => emitUiEvent('basquiat:save-status', { noteId: 'current', status: 'saving' }));
  act(() => vi.advanceTimersByTime(399));
  expect(screen.queryByText('Saving…')).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByText('Saving…')).toBeTruthy();
  act(() => emitUiEvent('basquiat:save-status', { noteId: 'current', status: 'saved' }));
  expect(screen.getByText('Saved')).toBeTruthy();
  act(() => vi.advanceTimersByTime(1200));
  expect(screen.queryByText('Saved')).toBeNull();
  view.unmount();
  vi.useRealTimers();
});
