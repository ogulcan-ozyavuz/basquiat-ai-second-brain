// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient, ReposProvider } from '../data/query';
import { makeRepos, type RepoFixture } from '../data/repos/testkit';
import { CapturePanel } from './CapturePanel';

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
let fixture: RepoFixture;
const close = vi.fn();
// JSDOM does not implement layout; ProseMirror asks Range for caret geometry.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();
function mount(mode: 'note' | 'task' = 'note') {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <ReposProvider repos={fixture.repos}>
        <CapturePanel embedded mode={mode} onClose={close} />
      </ReposProvider>
    </QueryClientProvider>,
  );
}
async function taskInput() {
  return screen.findByRole('combobox', { name: 'Task' });
}
beforeEach(async () => {
  fixture = await makeRepos();
  close.mockClear();
});
afterEach(() => {
  cleanup();
  fixture.close();
});
it('removed_chip_keeps_token_in_personal_task_title', async () => {
  mount('task');
  fireEvent.change(await taskInput(), { target: { value: 'call the bank yarın !high' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Remove priority' }));
  fireEvent.click(screen.getByRole('button', { name: /Add task/ }));
  await screen.findByText('Added to My tasks');
  expect((await fixture.repos.tasks.board({ scope: 'mine' }))[0]).toMatchObject({
    title: 'call the bank !high',
    priority: 'normal',
    assigneeId: null,
  });
});
it('parsed_tokens_are_highlighted_inline', async () => {
  mount('task');
  fireEvent.change(await taskInput(), { target: { value: 'call tomorrow !high' } });
  expect(document.querySelectorAll('.capture-token-due')).toHaveLength(1);
  expect(document.querySelectorAll('.capture-token-priority')).toHaveLength(1);
});
it('repeated_save_shortcut_creates_exactly_one_note', async () => {
  await fixture.repos.settings.set('capture.draft.note', { text: 'Only once' });
  mount();
  await screen.findByText('Only once');
  for (let i = 0; i < 3; i++) fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Enter', metaKey: true });
  await screen.findByText('Saved');
  expect(await fixture.repos.notes.count({})).toBe(1);
});
it('native_reopen_restores_draft_and_focus_without_reload', async () => {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ReposProvider repos={fixture.repos}>
        <CapturePanel mode="task" />
      </ReposProvider>
    </QueryClientProvider>,
  );
  fireEvent.change(await taskInput(), { target: { value: 'Still here' } });
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  await waitFor(() => expect(native.hide).toHaveBeenCalledWith({ restoreFocus: true }));
  await act(async () => {
    native.open?.({ mode: 'task' });
  });
  await waitFor(() => expect(document.querySelector('.capture-exit')).toBeNull());
  expect(((await taskInput()) as HTMLInputElement).value).toBe('Still here');
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('combobox')));
});
describe('Quick Capture', () => {
  it('draft_saved_every_300ms_and_restored', async () => {
    const view = mount('task');
    fireEvent.change(await taskInput(), { target: { value: 'İstanbul tomorrow' } });
    await waitFor(async () =>
      expect(await fixture.repos.settings.get('capture.draft.task', '')).toEqual(
        expect.objectContaining({ text: 'İstanbul tomorrow' }),
      ),
    );
    view.unmount();
    mount('task');
    await waitFor(() => expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('İstanbul tomorrow'));
  });
  it('cmd_enter_saves_note_and_enqueues_classify', async () => {
    await fixture.repos.settings.set('capture.draft.note', { text: 'A captured thought', private: false });
    mount();
    await screen.findByText('A captured thought');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Enter', metaKey: true });
    await screen.findByText('Saved');
    const notes = await fixture.repos.notes.list({}, { limit: 10, offset: 0 });
    expect(notes).toHaveLength(1);
    expect(notes[0].source).toBe('capture');
    expect(await fixture.repos.jobs.counts()).toMatchObject({ queued: 1 });
    expect(close).not.toHaveBeenCalled();
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
  });
  it('private_toggle_cmd_shift_l_skips_ai', async () => {
    await fixture.repos.settings.set('capture.draft.note', { text: 'Secret' });
    mount();
    await screen.findByText('Secret');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'L', metaKey: true, shiftKey: true });
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    await screen.findByText('Saved');
    expect(await fixture.repos.jobs.counts()).toMatchObject({ queued: 0 });
    expect((await fixture.repos.notes.list({}, { limit: 10, offset: 0 }))[0].aiExcluded).toBe(true);
  });
  it('task_mode_parses_and_routes', async () => {
    const person = await fixture.repos.people.create({
      name: 'Ayşe Kaya',
      handle: 'ayse',
      isTeamMember: true,
      createdBy: 'user',
    });
    mount('task');
    fireEvent.change(await taskInput(), { target: { value: '@ayse prepare Q1 report fri !high' } });
    await screen.findByText('Goes to Team board · Ayşe Kaya');
    fireEvent.click(screen.getByRole('button', { name: /Add task/ }));
    await screen.findByText("Added to Ayşe Kaya's tasks");
    const tasks = await fixture.repos.tasks.board({ scope: 'team' });
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({
      title: 'prepare Q1 report',
      assigneeId: person.id,
      priority: 'high',
      status: 'todo',
      createdVia: 'capture',
    });
    expect(tasks[0].dueDate).toBeTruthy();
    expect(await fixture.repos.tasks.board({ scope: 'mine' })).toHaveLength(0);
  });
  it('add_unknown_person_to_team', async () => {
    mount('task');
    fireEvent.change(await taskInput(), { target: { value: '@zeynep review deck', selectionStart: 7 } });
    fireEvent.click(await screen.findByRole('option', { name: "Add 'zeynep' to team" }));
    await screen.findByText('Goes to Team board · zeynep');
    fireEvent.click(screen.getByRole('button', { name: /Add task/ }));
    await screen.findByText("Added to zeynep's tasks");
    expect((await fixture.repos.people.resolve('zeynep'))?.isTeamMember).toBe(true);
    expect(await fixture.repos.tasks.board({ scope: 'team' })).toHaveLength(1);
  });
  it('empty_title_blocks_save', async () => {
    mount('task');
    fireEvent.change(await taskInput(), { target: { value: 'tomorrow !high' } });
    fireEvent.click(screen.getByRole('button', { name: /Add task/ }));
    await screen.findByText('Add a task title');
    expect(await fixture.repos.tasks.board({ scope: 'mine' })).toHaveLength(0);
  });
  it('tab_switches_mode_keeping_drafts', async () => {
    await fixture.repos.settings.set('capture.draft.note', { text: 'Keep this thought' });
    mount();
    await screen.findByText('Keep this thought');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab' });
    fireEvent.change(await taskInput(), { target: { value: 'Keep this task' } });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab' });
    await screen.findByText('Keep this thought');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab' });
    expect(((await taskInput()) as HTMLInputElement).value).toBe('Keep this task');
  });
  it('esc_hides_and_keeps_draft', async () => {
    mount('task');
    fireEvent.change(await taskInput(), { target: { value: 'Keep me' } });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(await fixture.repos.settings.get('capture.draft.task', null)).toEqual(
      expect.objectContaining({ text: 'Keep me' }),
    );
  });
  it('concurrent_main_edit_unaffected', async () => {
    const original = await fixture.repos.notes.create({
      bodyMd: 'Main editor text',
      source: 'editor',
      enqueueClassify: false,
    });
    await fixture.repos.settings.set('capture.draft.note', { text: 'Separate capture' });
    mount();
    await screen.findByText('Separate capture');
    fixture.emitted.length = 0;
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    await screen.findByText('Saved');
    expect((await fixture.repos.notes.get(original.id))?.bodyMd).toBe('Main editor text');
    const changes = fixture.emitted.filter((change) => change.tables.includes('notes'));
    expect(changes).toHaveLength(1);
    expect(changes[0].ids).not.toContain(original.id);
    await act(async () => {});
  });
});
