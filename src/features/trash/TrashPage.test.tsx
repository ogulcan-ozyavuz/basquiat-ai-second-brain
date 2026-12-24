// @vitest-environment jsdom
import { it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { makeRepos } from '../../data/repos/testkit';
import { createQueryClient, ReposProvider } from '../../data/query';
import { TrashPage } from './TrashPage';
it('trash_restore_and_delete_forever', async () => {
  const fixture = await makeRepos();
  const first = await fixture.repos.notes.create({
    title: 'Restore me',
    bodyMd: 'A',
    source: 'editor',
    enqueueClassify: false,
  });
  const second = await fixture.repos.notes.create({
    title: 'Delete me',
    bodyMd: 'B',
    source: 'editor',
    enqueueClassify: false,
  });
  await fixture.repos.notes.trash(first.id);
  await fixture.repos.notes.trash(second.id);
  const view = render(
    <QueryClientProvider client={createQueryClient()}>
      <ReposProvider repos={fixture.repos}>
        <TrashPage />
      </ReposProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Restore Restore me' }));
  await waitFor(async () => expect((await fixture.repos.notes.get(first.id))?.deletedAt).toBe(null));
  fireEvent.click(screen.getByRole('button', { name: 'Delete Delete me forever' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Delete forever' }));
  await waitFor(async () => expect(await fixture.repos.notes.get(second.id)).toBe(null));
  view.unmount();
  fixture.close();
});
