// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { createQueryClient, ReposProvider } from '../../data/query';
import { makeRepos, type RepoFixture } from '../../data/repos/testkit';
import type { NoteDetail, NoteListItem } from '../../data/types';
import { TooltipProvider } from '../../design';
import { useNoteAutosave } from './useNoteAutosave';
import { Timeline, groupTimeline } from './Timeline';
import { NoteHeader } from './NoteHeader';
import { ActionItemsTab } from './ActionItemsTab';
import { VersionHistoryDialog } from './VersionHistoryDialog';
import { NoteFilters, useNoteFilters } from './NoteFilters';
import { ProjectBriefCard } from './ProjectBriefCard';
import { EntityField } from './EntityFields';
let fixture: RepoFixture;
beforeEach(async () => {
  fixture = await makeRepos();
});
afterEach(() => {
  cleanup();
  fixture.close();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
function wrapper({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter>
      <QueryClientProvider client={createQueryClient()}>
        <ReposProvider repos={fixture.repos}>
          <TooltipProvider>{children}</TooltipProvider>
        </ReposProvider>
      </QueryClientProvider>
    </MemoryRouter>
  );
}
async function note() {
  const n = await fixture.repos.notes.create({
    title: 'Original',
    bodyMd: 'Original body',
    source: 'editor',
    enqueueClassify: false,
  });
  return (await fixture.repos.notes.get(n.id))!;
}
describe('note editing', () => {
  it('autosave_debounces_600ms_and_flushes_on_blur_and_unmount', async () => {
    const n = await note();
    vi.useFakeTimers();
    const { result, unmount } = renderHook(() => useNoteAutosave(n, fixture.repos), { wrapper });
    act(() => result.current.change({ bodyMd: 'First' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(599);
    });
    expect((await fixture.repos.notes.get(n.id))?.bodyMd).toBe('Original body');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect((await fixture.repos.notes.get(n.id))?.bodyMd).toBe('First');
    act(() => result.current.change({ title: 'Changed' }));
    await act(async () => {
      await result.current.flush();
    });
    expect((await fixture.repos.notes.get(n.id))?.title).toBe('Changed');
    act(() => result.current.change({ bodyMd: 'Unmount' }));
    unmount();
    vi.useRealTimers();
    await waitFor(async () => expect((await fixture.repos.notes.get(n.id))?.bodyMd).toBe('Unmount'));
  });
  it('external_change_does_not_clobber_unsaved_text', async () => {
    const n = await note();
    const { result, rerender } = renderHook(
      ({ value }: { value: NoteDetail }) => useNoteAutosave(value, fixture.repos),
      { initialProps: { value: n }, wrapper },
    );
    act(() => result.current.change({ bodyMd: 'Local draft' }));
    rerender({ value: { ...n, bodyMd: 'External body', title: 'External title' } });
    expect(result.current.draft.bodyMd).toBe('Local draft');
    await act(async () => {
      await result.current.flush();
    });
    expect((await fixture.repos.notes.get(n.id))?.bodyMd).toBe('Local draft');
  });
  it('flushes on visibility and window blur', async () => {
    const n = await note();
    const { result } = renderHook(() => useNoteAutosave(n, fixture.repos), { wrapper });
    act(() => result.current.change({ bodyMd: 'Hidden' }));
    fireEvent(window, new Event('blur'));
    await waitFor(async () => expect((await fixture.repos.notes.get(n.id))?.bodyMd).toBe('Hidden'));
    act(() => result.current.change({ bodyMd: 'Visibility' }));
    fireEvent(document, new Event('visibilitychange'));
    await waitFor(async () => expect((await fixture.repos.notes.get(n.id))?.bodyMd).toBe('Visibility'));
  });
  it('an AI edit landing while the user types is merged by field and kept in history', async () => {
    const n = await note();
    const { result } = renderHook(() => useNoteAutosave(n, fixture.repos), { wrapper });
    act(() => result.current.change({ bodyMd: 'User typing on top of the old text' }));
    // The AI retitles and rewrites the body against the version the editor loaded.
    await fixture.repos.notes.update(
      n.id,
      { title: 'AI title', bodyMd: 'AI rewrite' },
      { expectedContentHash: n.contentHash },
    );
    await act(async () => {
      await result.current.flush();
    });
    const saved = await fixture.repos.notes.get(n.id);
    expect(saved).toMatchObject({ title: 'AI title', bodyMd: 'User typing on top of the old text' });
    expect((await fixture.repos.versions.list(n.id)).some((v) => v.bodyMd === 'AI rewrite')).toBe(true);
  });
  it('chip_change_locks_field', async () => {
    const n = await note();
    const c = await fixture.repos.categories.create({ name: 'Work', createdBy: 'user' });
    render(<NoteHeader note={n} title={n.title} onTitleChange={() => {}} onBlur={() => {}} onBodyFocus={() => {}} />, {
      wrapper,
    });
    fireEvent.pointerDown(await screen.findByRole('button', { name: /Uncategorized/ }), { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Work' }));
    await waitFor(async () => expect((await fixture.repos.notes.get(n.id))?.categorySource).toBe('user'));
    expect((await fixture.repos.notes.get(n.id))?.categoryId).toBe(c.id);
  });
  it('action_item_convert_and_dismiss', async () => {
    const n = await note();
    await fixture.db.execute(
      "INSERT INTO action_items(id,note_id,title,state,created_at) VALUES ('a',?,'Write proposal','open',1),('b',?,'Discard idea','open',1)",
      [n.id, n.id],
    );
    render(<ActionItemsTab noteId={n.id} />, { wrapper });
    fireEvent.click((await screen.findAllByRole('button', { name: 'Add to my tasks' }))[0]!);
    await waitFor(async () => expect((await fixture.repos.actionItems.listForNote(n.id))[0]?.state).toBe('converted'));
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss Discard idea' }));
    await waitFor(async () =>
      expect((await fixture.repos.actionItems.listForNote(n.id)).find((i) => i.id === 'b')?.state).toBe('dismissed'),
    );
    expect((await fixture.repos.tasks.board({ scope: 'mine' }))[0]?.sourceNoteId).toBe(n.id);
  });
  it('version_restore_flow', async () => {
    const n = await note();
    await fixture.repos.versions.snapshot(n.id, 'before_ai_edit');
    await fixture.repos.notes.update(n.id, { bodyMd: 'New body' });
    render(<VersionHistoryDialog noteId={n.id} open onOpenChange={() => {}} beforeRestore={async () => {}} />, {
      wrapper,
    });
    fireEvent.click(await screen.findByRole('button', { name: /before ai edit/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Restore version' }));
    await waitFor(async () => expect((await fixture.repos.notes.get(n.id))?.bodyMd).toBe('Original body'));
    expect((await fixture.repos.versions.list(n.id)).some((v) => v.reason === 'before_restore')).toBe(true);
  });
});
describe('timeline', () => {
  it('timeline_day_groups_and_pinned_first', async () => {
    const n = await note();
    const base = (await fixture.repos.notes.list({}, { limit: 1, offset: 0 }))[0]!;
    const now = new Date(2026, 11, 24, 12).getTime();
    const groups = groupTimeline(
      [
        { ...base, id: n.id, createdAt: now },
        { ...base, id: 'pin', pinned: true, createdAt: now - 86400000 },
      ],
      now,
    );
    expect(groups[0]?.label).toBe('Pinned');
    expect(groups[0]?.notes[0]?.id).toBe('pin');
    expect(groups[1]?.label).toContain('Today');
  });
  it('ten_thousand_rows_virtualized', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute('data-index') ? 112 : 600;
    });
    await note();
    const base = (await fixture.repos.notes.list({}, { limit: 1, offset: 0 }))[0]!;
    const rows: NoteListItem[] = Array.from({ length: 10000 }, (_, i) => ({
      ...base,
      id: String(i),
      title: `Note ${i}`,
    }));
    render(<Timeline notes={rows} categories={[]} projects={[]} />, { wrapper });
    expect(screen.getAllByTestId('note-row').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('note-row').length).toBeLessThan(50);
  });
  it('clicking anywhere on a row opens the note; arrow keys + ⌫ move it to the trash', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute('data-index') ? 112 : 600;
    });
    const n = await note();
    const rows = await fixture.repos.notes.list({}, { limit: 10, offset: 0 });
    const Path = () => <output>{useLocation().pathname}</output>;
    render(
      <>
        <Timeline notes={rows} categories={[]} projects={[]} />
        <Path />
      </>,
      { wrapper },
    );
    fireEvent.click(screen.getByText('Original body'));
    expect(screen.getByRole('status').textContent).toBe(`/note/${n.id}`);
    const timeline = screen.getByRole('region', { name: 'Notes timeline' });
    fireEvent.keyDown(timeline, { key: 'ArrowDown' });
    fireEvent.keyDown(timeline, { key: 'Backspace' });
    await waitFor(async () => expect((await fixture.repos.notes.get(n.id))?.deletedAt).not.toBeNull());
  });
  it('filters_combine_and_persist_across_navigation', async () => {
    function Filters() {
      const state = useNoteFilters('test');
      return state.ready ? <NoteFilters filter={state.filter} onChange={state.setFilter} /> : null;
    }
    const c = await fixture.repos.categories.create({ name: 'Work', createdBy: 'user' });
    const first = render(<Filters />, { wrapper });
    await screen.findByRole('option', { name: 'Work' });
    fireEvent.change(await screen.findByLabelText('Category filter'), { target: { value: c.id } });
    fireEvent.change(screen.getByLabelText('Source filter'), { target: { value: 'capture' } });
    await waitFor(async () =>
      expect(await fixture.repos.settings.get('ui.notes.filters.test', {})).toEqual({
        categoryId: c.id,
        source: 'capture',
      }),
    );
    first.unmount();
    render(<Filters />, { wrapper });
    await screen.findByRole('option', { name: 'Work' });
    expect(((await screen.findByLabelText('Category filter')) as HTMLSelectElement).value).toBe(c.id);
    expect((screen.getByLabelText('Source filter') as HTMLSelectElement).value).toBe('capture');
  });
});

describe('editing edge cases', () => {
  it('adopts clean external edits, preserves all 50000 dirty characters', async () => {
    const n = await note();
    const { result, rerender } = renderHook(
      ({ value }: { value: NoteDetail }) => useNoteAutosave(value, fixture.repos),
      { initialProps: { value: n }, wrapper },
    );
    rerender({ value: { ...n, bodyMd: 'AI replacement' } });
    expect(result.current.draft.bodyMd).toBe('AI replacement');
    const text = 'ğ'.repeat(50000);
    act(() => result.current.change({ bodyMd: text }));
    rerender({ value: { ...n, bodyMd: 'Stale remote content' } });
    expect(result.current.draft.bodyMd).toBe(text);
    await act(async () => {
      await result.current.flush();
    });
    expect((await fixture.repos.notes.get(n.id))?.bodyMd).toBe(text);
  });
  it('serializes edits arriving during an in-flight save', async () => {
    const n = await note();
    const original = fixture.repos.notes.update;
    const { promise: gate, resolve: release } = Promise.withResolvers<void>();
    let first = true;
    fixture.repos.notes.update = async (id, patch) => {
      if (first) {
        first = false;
        await gate;
      }
      return original(id, patch);
    };
    const { result } = renderHook(() => useNoteAutosave(n, fixture.repos), { wrapper });
    act(() => result.current.change({ bodyMd: 'First change' }));
    let saving!: Promise<void>;
    act(() => {
      saving = result.current.flush();
    });
    act(() => result.current.change({ bodyMd: 'Last change', title: 'Last title' }));
    await act(async () => {
      release();
      await saving;
    });
    const saved = await fixture.repos.notes.get(n.id);
    expect(saved?.bodyMd).toBe('Last change');
    expect(saved?.title).toBe('Last title');
  });
  it('failed writes keep the draft available for retry', async () => {
    const n = await note();
    const original = fixture.repos.notes.update;
    let fail = true;
    fixture.repos.notes.update = async (id, patch) => {
      if (fail) throw new Error('Disk unavailable');
      return original(id, patch);
    };
    const { result } = renderHook(() => useNoteAutosave(n, fixture.repos), { wrapper });
    act(() => result.current.change({ bodyMd: 'Keep this draft' }));
    await act(async () => {
      await expect(result.current.flush()).rejects.toThrow('Disk unavailable');
    });
    expect(result.current.status).toBe('error');
    expect(result.current.draft.bodyMd).toBe('Keep this draft');
    fail = false;
    await act(async () => {
      await result.current.flush();
    });
    expect((await fixture.repos.notes.get(n.id))?.bodyMd).toBe('Keep this draft');
  });
  it('regenerate queues a project brief job', async () => {
    const project = await fixture.repos.projects.create({ name: 'Nuvio', createdBy: 'user' });
    render(<ProjectBriefCard project={project} />, { wrapper });
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate project brief' }));
    await waitFor(async () => expect((await fixture.repos.jobs.counts()).queued).toBe(1));
    expect((await fixture.repos.jobs.claimNext(Date.now()))?.kind).toBe('project_brief');
  });
  it('entity fields preserve dirty drafts across external updates and save on blur', async () => {
    const category = await fixture.repos.categories.create({ name: 'Work', createdBy: 'user' });
    const save = (name: string) => fixture.repos.categories.update(category.id, { name });
    const { rerender } = render(<EntityField label="Category name" value="Work" onSave={save} />);
    fireEvent.change(screen.getByLabelText('Category name'), { target: { value: 'İş planı' } });
    rerender(<EntityField label="Category name" value="External rename" onSave={save} />);
    expect((screen.getByLabelText('Category name') as HTMLInputElement).value).toBe('İş planı');
    fireEvent.blur(screen.getByLabelText('Category name'));
    await waitFor(async () => expect((await fixture.repos.categories.get(category.id))?.name).toBe('İş planı'));
  });
});
