// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { makeRepos, type RepoFixture } from '../../data/repos/testkit';
import { ReposProvider, createQueryClient, invalidateForChange } from '../../data/query';
import { AiRuntimeProvider } from './AiRuntimeContext';
import { AICommandBar } from './AICommandBar';
import { AskAIPanel } from './AskAIPanel';
import { FakeClient, reply, toolReply } from '../../ai/testing/fakeClient';
import type { AiDeps } from '../../ai/deps';
import type { AiRuntime } from '../../ai/runtime';
import { TooltipProvider } from '../../design';
import { CitationChip } from './CitationChip';
import { AIResponseCard } from './AIResponseCard';
let fixture: RepoFixture;
afterEach(() => {
  cleanup();
  fixture?.close();
});
async function mount(options: { private?: boolean; noKey?: boolean; ask?: boolean; client?: FakeClient } = {}) {
  fixture = await makeRepos();
  const note = await fixture.repos.notes.create({
    title: 'Draft',
    bodyMd: 'Original wording',
    aiExcluded: options.private,
    source: 'editor',
    enqueueClassify: false,
  });
  const client =
    options.client ??
    new FakeClient([
      toolReply('replace_note', { body_md: 'Clearer wording' }),
      reply([{ type: 'text', text: 'Here is a clearer version.', citations: null }]),
    ]);
  const deps: AiDeps = {
    client,
    repos: fixture.repos,
    models: { fast: 'fake', smart: 'fake' },
    now: Date.now,
    today: () => '2026-12-24',
    timeZone: 'UTC',
  };
  const runtime: AiRuntime = {
    availability: () => (options.noKey ? 'no_key' : 'ready'),
    subscribe: () => () => {},
    reload: async () => {},
    deps: () => (options.noKey ? null : deps),
    stop() {},
  };
  const query = createQueryClient();
  render(
    <MemoryRouter>
      <TooltipProvider>
        <QueryClientProvider client={query}>
          <ReposProvider repos={fixture.repos}>
            <AiRuntimeProvider runtime={runtime}>
              {options.ask ? (
                <AskAIPanel context={{ kind: 'note', noteId: note.id, projectId: null }} />
              ) : (
                <AICommandBar noteId={note.id} />
              )}
            </AiRuntimeProvider>
          </ReposProvider>
        </QueryClientProvider>
      </TooltipProvider>
    </MemoryRouter>,
  );
  return {
    note,
    client,
    refresh: async () => {
      for (const event of fixture.emitted.splice(0)) await invalidateForChange(query, event);
    },
  };
}
describe('AI user experience', () => {
  it('rewrite_shows_diff_and_applies_only_on_click', async () => {
    const { note } = await mount();
    const input = await screen.findByPlaceholderText('Ask AI to edit, organize, or act on this note…');
    await waitFor(() => expect((input as HTMLTextAreaElement).disabled).toBe(false));
    fireEvent.change(input, { target: { value: 'Rewrite clearer' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await screen.findByText('Clearer wording');
    expect((await fixture.repos.notes.get(note.id))?.bodyMd).toBe('Original wording');
    fireEvent.click(screen.getByRole('button', { name: /^Apply$/ }));
    await waitFor(async () => expect((await fixture.repos.notes.get(note.id))?.bodyMd).toBe('Clearer wording'));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo change' }));
    await waitFor(async () => expect((await fixture.repos.notes.get(note.id))?.bodyMd).toBe('Original wording'));
  });
  it('private_note_disables_bar', async () => {
    await mount({ private: true });
    await screen.findByText("Private notes aren't sent to AI");
    expect(
      (screen.getByPlaceholderText('Ask AI to edit, organize, or act on this note…') as HTMLTextAreaElement).disabled,
    ).toBe(true);
  });
  it('no_key_banner', async () => {
    await mount({ noKey: true, ask: true });
    expect(await screen.findByText('Add an Anthropic API key to turn on AI organizing and Ask AI.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open settings' })).toBeTruthy();
  });
  it('stop_button_cancels_stream', async () => {
    const client = new FakeClient();
    let signal: AbortSignal | undefined;
    client.stream = async (_params, options) => {
      signal = options.signal;
      const { promise, resolve } = Promise.withResolvers<void>();
      options.signal?.addEventListener('abort', () => resolve(), { once: true });
      await promise;
      throw new DOMException('Cancelled', 'AbortError');
    };
    await mount({ client });
    const input = screen.getByPlaceholderText('Ask AI to edit, organize, or act on this note…');
    await waitFor(() => expect((input as HTMLTextAreaElement).disabled).toBe(false));
    fireEvent.change(input, { target: { value: 'Summarize' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(signal).toBeDefined());
    fireEvent.click(screen.getByRole('button', { name: 'Stop AI' }));
    await waitFor(() => expect(signal?.aborted).toBe(true));
  });
});
it('citation_click_opens_note', async () => {
  fixture = await makeRepos();
  const note = await fixture.repos.notes.create({
    title: 'Pricing decision',
    bodyMd: 'Pricing',
    source: 'editor',
    enqueueClassify: false,
  });
  render(
    <MemoryRouter>
      <QueryClientProvider client={createQueryClient()}>
        <ReposProvider repos={fixture.repos}>
          <Routes>
            <Route path="/" element={<CitationChip citation={{ kind: 'note', id: note.id }} number={1} />} />
            <Route path="/note/:id" element={<h1>Opened pricing note</h1>} />
          </Routes>
        </ReposProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole('link', { name: 'Open source 1: Pricing decision' }));
  expect(await screen.findByRole('heading', { name: 'Opened pricing note' })).toBeTruthy();
});
it('undo_remains_available_without_an_api_key_or_runtime', async () => {
  fixture = await makeRepos();
  const note = await fixture.repos.notes.create({ bodyMd: 'Source', source: 'editor', enqueueClassify: false });
  const request = await fixture.repos.aiLog.createRequest({ noteId: note.id, prompt: 'Create task' });
  const task = await fixture.repos.tasks.create({ title: 'Created by AI', createdVia: 'ai' });
  const action = await fixture.repos.aiLog.addAction(request.id, {
    tool: 'create_task',
    input: { title: task.title },
    inverse: {
      delete_task_id: task.id,
      expectedUpdatedAt: task.updatedAt,
      expectedLastActivityAt: task.lastActivityAt,
    },
    state: 'applied',
  });
  render(
    <TooltipProvider>
      <ReposProvider repos={fixture.repos}>
        <AIResponseCard
          text="Created a task."
          actions={[action]}
          running={false}
          model="AI"
          before={{ title: '', bodyMd: 'Source' }}
          onActions={() => {}}
          onClose={() => {}}
        />
      </ReposProvider>
    </TooltipProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Undo change' }));
  await waitFor(async () => expect(await fixture.repos.aiLog.getAction(action.id)).toMatchObject({ state: 'undone' }));
});
