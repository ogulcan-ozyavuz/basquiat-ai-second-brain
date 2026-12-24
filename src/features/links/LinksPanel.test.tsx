// @vitest-environment jsdom
import { it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReposProvider, createQueryClient, invalidateForChange } from '../../data/query';
import { makeRepos } from '../../data/repos/testkit';
import { LinksPanel } from './LinksPanel';
import { TooltipProvider } from '../../design';
it('links_tab_reject_removes_row', async () => {
  const fixture = await makeRepos();
  const client = createQueryClient();
  try {
    const a = await fixture.repos.notes.create({
      title: 'Source',
      bodyMd: 'Source',
      source: 'editor',
      enqueueClassify: false,
    });
    const b = await fixture.repos.notes.create({
      title: 'Related decision',
      bodyMd: 'Decision',
      source: 'editor',
      enqueueClassify: false,
    });
    await fixture.repos.links.replaceAi(a.id, [{ noteId: b.id, strength: 0.9, reason: 'Shared decision' }]);
    render(
      <MemoryRouter>
        <TooltipProvider>
          <QueryClientProvider client={client}>
            <ReposProvider repos={fixture.repos}>
              <LinksPanel noteId={a.id} />
            </ReposProvider>
          </QueryClientProvider>
        </TooltipProvider>
      </MemoryRouter>,
    );
    await screen.findByText('Related decision');
    fireEvent.click(screen.getByRole('button', { name: 'Not related' }));
    await waitFor(async () => expect((await fixture.repos.links.forNote(a.id)).aiRelated).toEqual([]));
    await invalidateForChange(client, { tables: ['note_links'] });
    await waitFor(() => expect(screen.queryByText('Related decision')).toBeNull());
  } finally {
    cleanup();
    client.clear();
    fixture.close();
  }
});
