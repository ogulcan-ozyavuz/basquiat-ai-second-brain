// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient, ReposProvider } from '../../data/query';
import { makeRepos, type RepoFixture } from '../../data/repos/testkit';
import { AiRuntimeProvider } from '../ask/AiRuntimeContext';
import { SettingsDialog } from './SettingsDialog';
import { Onboarding } from '../onboarding/Onboarding';
import type { SettingsSection } from '../../app/context';
import { TooltipProvider } from '../../design';
const stopListening = vi.hoisted(() => vi.fn());
const native = vi.hoisted(() => ({
  keychain: {
    getApiKey: vi.fn(async (): Promise<string | null> => null),
    setApiKey: vi.fn(async () => {}),
    deleteApiKey: vi.fn(async () => {}),
  },
  shortcuts: {
    update: vi.fn(async () => ({ ok: false, which: 'quickNote', error: 'This shortcut is used by another app' })),
  },
  autostart: { isEnabled: vi.fn(async () => false), setEnabled: vi.fn(async () => {}) },
  tray: { setVisible: vi.fn(async () => {}) },
  events: {
    listen: vi.fn(async (_name: string, _handler: (payload: { mode: 'note' | 'task' }) => void) => stopListening),
  },
  dbPath: vi.fn(async (): Promise<string> => {
    throw new Error('Unavailable in web mode');
  }),
  backup: { last: vi.fn(async () => null), now: vi.fn() },
  files: { pickDirectory: vi.fn(), writeFiles: vi.fn(), revealInFinder: vi.fn() },
}));
vi.mock('../../platform', () => ({ getPlatform: () => native }));
const models = vi.hoisted(() =>
  vi.fn(async () => [{ id: 'claude-haiku-4-5', displayName: 'Haiku', createdAt: '2025' }]),
);
vi.mock('../../ai', () => ({ createAnthropicClient: () => ({ listModels: models }) }));
let fixture: RepoFixture;
const reload = vi.fn(async () => {});
beforeEach(async () => {
  fixture = await makeRepos();
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  fixture.close();
});
function mount(section: SettingsSection | 'onboarding') {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <ReposProvider repos={fixture.repos}>
        <TooltipProvider>
          <AiRuntimeProvider
            runtime={{ reload, availability: () => 'no_key', subscribe: () => () => {}, deps: () => null, stop() {} }}
          >
            {section === 'onboarding' ? (
              <Onboarding onDone={done} />
            ) : (
              <SettingsDialog section={section} onSectionChange={() => {}} onClose={() => {}} />
            )}
          </AiRuntimeProvider>
        </TooltipProvider>
      </ReposProvider>
    </QueryClientProvider>,
  );
}
const done = vi.fn();
it('shortcut_recorder_requires_modifier_and_shows_conflict', async () => {
  mount('shortcuts');
  const recorder = await screen.findByRole('button', { name: 'Record Quick note shortcut' });
  fireEvent.click(recorder);
  fireEvent.keyDown(recorder, { key: 'n', code: 'KeyN' });
  expect(await screen.findByText('Use Control, Option, or Command with a key.')).toBeTruthy();
  fireEvent.keyDown(recorder, { key: 'n', code: 'KeyN', ctrlKey: true, altKey: true });
  expect(await screen.findByText('This shortcut is used by another app')).toBeTruthy();
  expect(await fixture.repos.settings.get('shortcuts.quickNote', null)).toBeNull();
});
it('in_app_shortcut_is_explained_saved_and_reset', async () => {
  mount('shortcuts');
  const recorder = await screen.findByRole('button', { name: 'Record New note shortcut' });
  fireEvent.click(recorder);
  fireEvent.keyDown(recorder, { key: 'k', code: 'KeyK', metaKey: true });
  expect(await screen.findByText('⌘K is already used for Search and commands.')).toBeTruthy();
  fireEvent.click(recorder);
  fireEvent.keyDown(recorder, { key: 'e', code: 'KeyE', metaKey: true });
  await waitFor(async () =>
    expect(await fixture.repos.settings.get('shortcuts.app', {})).toEqual({ 'new-note': 'Super+E' }),
  );
  expect(await within(recorder).findByText('E')).toBeTruthy();
  fireEvent.click(await screen.findByRole('button', { name: 'Reset New note shortcut' }));
  await waitFor(async () => expect(await fixture.repos.settings.get('shortcuts.app', null)).toEqual({}));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Reset New note shortcut' })).toBeNull());
  expect(within(recorder).getByText('N')).toBeTruthy();
});
it('api_key_test_shows_status', async () => {
  mount('ai');
  fireEvent.change(await screen.findByLabelText('Anthropic API key'), { target: { value: 'sk-test' } });
  fireEvent.click(screen.getByRole('button', { name: 'Test' }));
  expect(await screen.findByText('OK')).toBeTruthy();
});
it('category_archive_confirms_and_requeues', async () => {
  const category = await fixture.repos.categories.create({ name: 'Research', createdBy: 'user' });
  const note = await fixture.repos.notes.create({
    bodyMd: 'Study',
    source: 'editor',
    categoryId: category.id,
    enqueueClassify: false,
  });
  mount('categories');
  fireEvent.click(await screen.findByRole('button', { name: 'Archive Research' }));
  expect(await fixture.repos.categories.get(category.id)).toMatchObject({ archivedAt: null });
  fireEvent.click(screen.getByRole('button', { name: 'Archive category' }));
  await waitFor(async () => expect((await fixture.repos.categories.get(category.id))?.archivedAt).not.toBeNull());
  expect((await fixture.repos.notes.get(note.id))?.categoryId).toBeNull();
});
it('team_archive_blocked_with_open_tasks', async () => {
  const person = await fixture.repos.people.create({ name: 'Mert', isTeamMember: true, createdBy: 'user' });
  await fixture.repos.tasks.create({ title: 'Ship', assigneeId: person.id, createdVia: 'board' });
  mount('team');
  fireEvent.click(await screen.findByRole('button', { name: 'Archive Mert' }));
  expect(await screen.findByText(/reassign them first/i)).toBeTruthy();
  expect((await fixture.repos.people.get(person.id))?.archivedAt).toBeNull();
});
it('usage_and_filing_accuracy_render', async () => {
  await fixture.repos.aiLog.recordUsage({
    feature: 'classify',
    model: 'claude-haiku-4-5',
    inputTokens: 1200,
    outputTokens: 200,
    cacheReadTokens: 0,
  });
  mount('ai');
  expect(await screen.findByText('1,200')).toBeTruthy();
  expect(screen.getByText('Filing accuracy')).toBeTruthy();
});
it('onboarding_seeds_categories_and_marks_done', async () => {
  mount('onboarding');
  fireEvent.click(screen.getByRole('button', { name: 'Get started' }));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  await waitFor(async () => expect(await fixture.repos.settings.get('onboarding.done', false)).toBe(true));
  expect(await fixture.repos.categories.list()).toHaveLength(5);
  expect(native.autostart.setEnabled).toHaveBeenCalledWith(true);
  expect(done).toHaveBeenCalled();
});
it('data_errors_render_as_banner', async () => {
  mount('data');
  expect(await screen.findByRole('alert')).toHaveProperty(
    'textContent',
    expect.stringContaining('Unavailable in web mode'),
  );
});
it('model_controls_are_visible_before_testing_key', async () => {
  mount('ai');
  expect(await screen.findByLabelText('Fast model')).toBeTruthy();
  expect(screen.getByLabelText('Smart model')).toBeTruthy();
});
it('key_model_and_auto_organize_changes_reload_runtime', async () => {
  mount('ai');
  const input = await screen.findByLabelText('Anthropic API key');
  fireEvent.change(input, { target: { value: 'sk-new' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save key' }));
  await waitFor(() => expect(native.keychain.setApiKey).toHaveBeenCalledWith('sk-new'));
  await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole('button', { name: 'Test' }));
  await screen.findByText('OK');
  fireEvent.change(screen.getByLabelText('Fast model'), { target: { value: 'claude-haiku-4-5' } });
  await waitFor(async () => expect(await fixture.repos.settings.get('ai.fastModel', '')).toBe('claude-haiku-4-5'));
  fireEvent.click(screen.getByRole('switch', { name: 'Auto-organize new notes' }));
  await waitFor(async () => expect(await fixture.repos.settings.get('ai.autoOrganize', true)).toBe(false));
  expect(reload).toHaveBeenCalledTimes(3);
});
it('api_key_error_is_visible_without_saving_invalid_key', async () => {
  models.mockRejectedValueOnce(new Error('Invalid API key'));
  mount('ai');
  fireEvent.change(await screen.findByLabelText('Anthropic API key'), { target: { value: 'bad-key' } });
  fireEvent.click(screen.getByRole('button', { name: 'Test' }));
  expect(await screen.findByText('Invalid API key')).toBeTruthy();
  expect(native.keychain.setApiKey).not.toHaveBeenCalled();
});
it('shortcut_live_test_listens_and_unsubscribes', async () => {
  mount('onboarding');
  fireEvent.click(screen.getByRole('button', { name: 'Get started' }));
  await waitFor(() => expect(native.events.listen).toHaveBeenCalled());
  const listener = native.events.listen.mock.calls[0]!;
  expect(listener[0]).toBe('capture://open');
  act(() => listener[1]({ mode: 'note' }));
  expect(screen.getByLabelText('note shortcut tested')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(stopListening).toHaveBeenCalledOnce();
});
it('category_reorder_and_description_are_persisted', async () => {
  const first = await fixture.repos.categories.create({ name: 'First', createdBy: 'user' });
  const second = await fixture.repos.categories.create({ name: 'Second', createdBy: 'user' });
  mount('categories');
  fireEvent.click(await screen.findByRole('button', { name: 'Move Second up' }));
  await waitFor(async () => expect((await fixture.repos.categories.list())[0]?.id).toBe(second.id));
  const input = screen.getByLabelText('Description for First');
  fireEvent.change(input, { target: { value: 'Useful research' } });
  fireEvent.blur(input);
  await waitFor(async () =>
    expect((await fixture.repos.categories.get(first.id))?.description).toBe('Useful research'),
  );
});
it('export_writes_all_markdown_files_to_chosen_directory', async () => {
  await fixture.repos.notes.create({
    title: 'Export me',
    bodyMd: 'Local knowledge',
    source: 'editor',
    enqueueClassify: false,
  });
  native.files.pickDirectory.mockResolvedValueOnce('/chosen');
  mount('data');
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Export all as Markdown' }));
  await waitFor(() =>
    expect(native.files.writeFiles).toHaveBeenCalledWith('/chosen', [
      expect.objectContaining({
        relPath: expect.stringContaining('Export me.md'),
        content: expect.stringContaining('Local knowledge'),
      }),
    ]),
  );
});
it('export_web_rejection_is_reported', async () => {
  native.files.pickDirectory.mockRejectedValueOnce(new Error('Export requires the desktop app'));
  mount('data');
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Export all as Markdown' }));
  expect(await screen.findByText('Export requires the desktop app')).toBeTruthy();
});
it('onboarding_finish_failure_keeps_onboarding_incomplete', async () => {
  native.autostart.setEnabled.mockRejectedValueOnce(new Error('Login permission denied'));
  mount('onboarding');
  fireEvent.click(screen.getByRole('button', { name: 'Get started' }));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  expect(await screen.findByText('Login permission denied')).toBeTruthy();
  expect(await fixture.repos.settings.get('onboarding.done', false)).toBe(false);
  expect(done).not.toHaveBeenCalled();
});
