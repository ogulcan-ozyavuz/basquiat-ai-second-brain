// @vitest-environment jsdom
import { it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { makeRepos } from '../../data/repos/testkit';
import { createQueryClient, ReposProvider } from '../../data/query';
import { CommandContext } from '../../app/CommandContext';
import { CommandPalette } from './CommandPalette';
it('groups real search results and dispatches a keyboard-selected command', async () => {
  const fixture = await makeRepos();
  await fixture.repos.notes.create({
    title: 'Pricing decision',
    bodyMd: 'Pricing tiers discussed',
    source: 'editor',
    enqueueClassify: false,
  });
  await fixture.repos.projects.create({ name: 'Pricing project', createdBy: 'user' });
  await fixture.repos.tasks.create({ title: 'Pricing follow-up', createdVia: 'board' });
  let command = '';
  let open = true;
  const view = render(
    <QueryClientProvider client={createQueryClient()}>
      <ReposProvider repos={fixture.repos}>
        <MemoryRouter>
          <CommandContext.Provider
            value={(value) => {
              command = value;
            }}
          >
            <CommandPalette
              open
              onOpenChange={(value) => {
                open = value;
              }}
            />
          </CommandContext.Provider>
        </MemoryRouter>
      </ReposProvider>
    </QueryClientProvider>,
  );
  const input = screen.getByRole('combobox');
  fireEvent.change(input, { target: { value: 'pricing' } });
  expect(await screen.findByRole('group', { name: 'Notes' })).toBeTruthy();
  expect(screen.getByRole('group', { name: 'Tasks' })).toBeTruthy();
  expect(screen.getByRole('group', { name: 'Projects & people' })).toBeTruthy();
  expect(document.querySelector('mark')?.textContent?.toLowerCase()).toContain('pricing');
  fireEvent.change(input, { target: { value: 'new' } });
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(command).toBe('new-task');
  expect(open).toBe(false);
  view.unmount();
  fixture.close();
});
