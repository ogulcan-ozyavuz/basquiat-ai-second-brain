// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createQueryClient, ReposProvider } from '../data/query';
import { makeRepos, type RepoFixture } from '../data/repos/testkit';
import { CapturePanel } from './CapturePanel';
import { useDraft } from './useDraft';

const native = vi.hoisted(() => ({
  hide: vi.fn(async () => {}),
  open: undefined as undefined | ((payload: { mode: 'note' | 'task' }) => void),
}));
vi.mock('../platform', () => ({
  getPlatform: () => ({
    capture: { hide: native.hide },
    events: {
      listen: async (_name: string, handler: typeof native.open) => {
        native.open = handler;
        return () => {
          native.open = undefined;
        };
      },
    },
  }),
}));
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();
let fixture: RepoFixture;
function deferred() {
  return Promise.withResolvers<void>();
}
function Wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={createQueryClient()}>
      <ReposProvider repos={fixture.repos}>{children}</ReposProvider>
    </QueryClientProvider>
  );
}
beforeEach(async () => {
  fixture = await makeRepos();
  native.hide.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  fixture.close();
});

it('old_deferred_save_cannot_clear_or_dismiss_reopened_session', async () => {
  const gate = deferred();
  const create = fixture.repos.tasks.create;
  vi.spyOn(fixture.repos.tasks, 'create').mockImplementation(async (input) => {
    await gate.promise;
    return create(input);
  });
  render(<CapturePanel mode="task" />, { wrapper: Wrapper });
  await waitFor(() =>
    expect((screen.getByRole('button', { name: /Add task/ }) as HTMLButtonElement).disabled).toBe(false),
  );
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Submitted task' } });
  fireEvent.click(screen.getByRole('button', { name: /Add task/ }));
  fireEvent(window, new Event('blur'));
  await waitFor(() => expect(native.hide).toHaveBeenCalledWith({ restoreFocus: false }));
  native.hide.mockClear();
  await act(async () => {
    native.open?.({ mode: 'task' });
  });
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'New session draft' } });
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Enter', metaKey: true });
  await act(async () => {
    gate.resolve();
    await gate.promise;
  });
  await waitFor(async () => expect(await fixture.repos.tasks.board({ scope: 'mine' })).toHaveLength(1));
  await act(async () => {
    const delay = deferred();
    setTimeout(delay.resolve, 700);
    await delay.promise;
  });
  expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('New session draft');
  expect(await fixture.repos.settings.get('capture.draft.task', null)).toEqual(
    expect.objectContaining({ text: 'New session draft' }),
  );
  expect(native.hide).not.toHaveBeenCalled();
});

it('continuous_typing_persists_at_bounded_300ms_cadence', async () => {
  const { result } = renderHook(() => useDraft('task'), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.ready).toBe(true));
  vi.useFakeTimers();
  for (let i = 1; i <= 9; i++) {
    act(() => result.current.update({ text: 'x'.repeat(i) }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    if (i % 3 === 0)
      expect(await fixture.repos.settings.get('capture.draft.task', null)).toEqual(
        expect.objectContaining({ text: 'x'.repeat(i) }),
      );
  }
});

it.each([true, false])('window_blur_flushes_and_dismisses_embedded_%s', async (embedded) => {
  const close = vi.fn();
  render(<CapturePanel embedded={embedded} mode="task" onClose={close} />, { wrapper: Wrapper });
  fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'Before blur' } });
  fireEvent(window, new Event('blur'));
  await waitFor(() =>
    embedded ? expect(close).toHaveBeenCalledOnce() : expect(native.hide).toHaveBeenCalledWith({ restoreFocus: false }),
  );
  expect(await fixture.repos.settings.get('capture.draft.task', null)).toEqual(
    expect.objectContaining({ text: 'Before blur' }),
  );
});

it('initial_input_accepts_keystrokes_before_draft_reads_finish', async () => {
  const gate = deferred();
  const get = fixture.repos.settings.get;
  vi.spyOn(fixture.repos.settings, 'get').mockImplementation(async (key, fallback) => {
    if (key.startsWith('capture.draft')) await gate.promise;
    return get(key, fallback);
  });
  render(<CapturePanel embedded mode="task" />, { wrapper: Wrapper });
  const input = screen.getByRole('combobox');
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: 'First keystrokes' } });
  await act(async () => {
    gate.resolve();
    await gate.promise;
  });
  expect((input as HTMLInputElement).value).toBe('First keystrokes');
});

it('reopen_focus_is_synchronous_even_when_switching_mode', async () => {
  render(<CapturePanel mode="note" />, { wrapper: Wrapper });
  await waitFor(() => expect(native.open).toBeDefined());
  act(() => {
    native.open?.({ mode: 'task' });
    expect(document.activeElement).toBe(screen.getByRole('combobox'));
  });
  expect(screen.getByRole('combobox').getAttribute('placeholder')).toBe(
    'Add a task — use @name to assign, fri for a date, !high for priority',
  );
});

it('initial_note_editor_has_focus_before_async_draft_hydration', async () => {
  const gate = deferred();
  const get = fixture.repos.settings.get;
  vi.spyOn(fixture.repos.settings, 'get').mockImplementation(async (key, fallback) => {
    if (key.startsWith('capture.draft')) await gate.promise;
    return get(key, fallback);
  });
  render(<CapturePanel embedded />, { wrapper: Wrapper });
  expect(document.activeElement).toBe(screen.getByRole('textbox'));
  await act(async () => {
    gate.resolve();
    await gate.promise;
  });
});

it('stale_completion_never_clears_an_unchanged_reopened_draft', async () => {
  const gate = deferred();
  const create = fixture.repos.tasks.create;
  vi.spyOn(fixture.repos.tasks, 'create').mockImplementation(async (input) => {
    await gate.promise;
    return create(input);
  });
  render(<CapturePanel mode="task" />, { wrapper: Wrapper });
  await waitFor(() =>
    expect((screen.getByRole('button', { name: /Add task/ }) as HTMLButtonElement).disabled).toBe(false),
  );
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Keep visible on reopen' } });
  fireEvent.click(screen.getByRole('button', { name: /Add task/ }));
  await act(async () => {
    native.open?.({ mode: 'task' });
    gate.resolve();
    await gate.promise;
  });
  expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('Keep visible on reopen');
});
