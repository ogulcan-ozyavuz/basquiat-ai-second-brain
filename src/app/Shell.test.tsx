// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { makeRepos, type RepoFixture } from '../data/repos/testkit';
import { createQueryClient, ReposProvider } from '../data/query';
import { TooltipProvider } from '../design';
import { createWebPlatform } from '../platform/web';
import { Shell } from './Shell';
vi.mock('./routes', () => ({ AppRoutes: () => <div>Center content</div> }));
vi.mock('./RightPanel', () => ({ RightPanel: () => <div>Right content</div> }));
vi.mock('../features/settings/SettingsDialog', () => ({
  SettingsDialog: ({
    section,
    onClose,
    onSectionChange,
  }: {
    section: string;
    onClose(): void;
    onSectionChange(section: string): void;
  }) => (
    <div role="dialog" aria-label={'Settings ' + section}>
      <button onClick={() => onSectionChange('team')}>Team settings</button>
      <button onClick={onClose}>Close settings</button>
    </div>
  ),
}));
let fixture: RepoFixture;
beforeEach(async () => {
  fixture = await makeRepos();
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1360 });
  window.matchMedia = vi
    .fn()
    .mockImplementation(() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  cleanup();
  fixture.close();
});
async function mount(kind: 'web' | 'tauri' = 'web') {
  const platform = { ...(await createWebPlatform('main', fixture.db)), kind };
  const client = createQueryClient();
  render(
    <QueryClientProvider client={client}>
      <ReposProvider repos={fixture.repos}>
        <TooltipProvider>
          <MemoryRouter initialEntries={['/notes']}>
            <Shell services={{ platform, repos: fixture.repos, client, onboarding: true, dispose() {} }} />
          </MemoryRouter>
        </TooltipProvider>
      </ReposProvider>
    </QueryClientProvider>,
  );
  await screen.findByText('Center content');
  return platform;
}
describe('shell integration', () => {
  it('keyboard creates notes, toggles persisted rail and opens URL-backed settings', async () => {
    await mount();
    fireEvent.keyDown(window, { key: 'n', metaKey: true });
    await waitFor(async () => expect(await fixture.repos.notes.count({})).toBe(1));
    fireEvent.keyDown(window, { key: '\\', metaKey: true });
    await waitFor(async () => expect(await fixture.repos.settings.get('ui.sidebar', false)).toBe(true));
    fireEvent.keyDown(window, { key: ',', metaKey: true });
    expect(screen.getByRole('dialog', { name: 'Settings general' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Team settings' }));
    expect(screen.getByRole('dialog', { name: 'Settings team' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close settings' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('a shortcut changed in settings takes over from the default', async () => {
    await fixture.repos.settings.set('shortcuts.app', { 'new-note': 'Super+E' });
    await mount();
    // The header hint shows the saved keys once the keymap has loaded.
    const newNote = screen.getByRole('button', { name: /New note/ });
    await waitFor(() => expect(within(newNote).getByText('E')).toBeTruthy());
    fireEvent.keyDown(window, { key: 'n', code: 'KeyN', metaKey: true });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await fixture.repos.notes.count({})).toBe(0);
    fireEvent.keyDown(window, { key: 'e', code: 'KeyE', metaKey: true });
    await waitFor(async () => expect(await fixture.repos.notes.count({})).toBe(1));
  });
  it('dropping a note onto a category sets user-locked filing', async () => {
    const category = await fixture.repos.categories.create({ name: 'Work', createdBy: 'user' });
    const note = await fixture.repos.notes.create({ bodyMd: 'Move me', source: 'editor', enqueueClassify: false });
    await mount();
    const target = await screen.findByRole('button', { name: 'Work' });
    fireEvent.drop(target, { dataTransfer: { getData: () => note.id } });
    await waitFor(async () => expect((await fixture.repos.notes.get(note.id))?.categorySource).toBe('user'));
    expect((await fixture.repos.notes.get(note.id))?.categoryId).toBe(category.id);
  });
  it('narrow right panel opens only on request and closes on navigation', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1100 });
    await mount();
    expect(screen.queryByText('Right content')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Toggle right panel' }));
    expect(screen.getByText('Right content')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'My tasks' }));
    expect(screen.queryByText('Right content')).toBeNull();
  });
});
