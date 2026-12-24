// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { makeRepos, type RepoFixture } from '../../data/repos/testkit';
import { createQueryClient, ReposProvider } from '../../data/query';
import { MyTasksPage } from './MyTasksPage';
import { TeamPage } from '../team/TeamPage';
import { TaskDetailSheet } from './TaskDetailSheet';
import { persistBoardDrop, moveAnnouncement, dropAnnouncement, statusLabels } from './useBoardDnd';
import { useState } from 'react';
import { Toaster } from '../../design';
import { TooltipProvider } from '@radix-ui/react-tooltip';
let f: RepoFixture;
let now = Date.now();
beforeEach(async () => {
  now = Date.now();
  f = await makeRepos({ now: () => now });
});
afterEach(() => {
  cleanup();
  f.close();
});
function mount(element: React.ReactNode) {
  const client = createQueryClient();
  return render(
    <TooltipProvider>
      <QueryClientProvider client={client}>
        <ReposProvider repos={f.repos}>
          <MemoryRouter>
            {element}
            <Toaster />
          </MemoryRouter>
        </ReposProvider>
      </QueryClientProvider>
    </TooltipProvider>,
  );
}
/** Picks a value from a design Menu opened by the trigger with this accessible name. */
async function pick(trigger: string, option: string) {
  const button = await screen.findByRole('button', { name: trigger });
  fireEvent.pointerDown(button, { button: 0, ctrlKey: false, pointerType: 'mouse' });
  fireEvent.click(await screen.findByRole('menuitem', { name: option }));
}
it('drag_reorder_persists', async () => {
  const a = await f.repos.tasks.create({ title: 'A', createdVia: 'board' });
  const b = await f.repos.tasks.create({ title: 'B', createdVia: 'board' });
  const cards = await f.repos.tasks.board({ scope: 'mine' });
  await persistBoardDrop(f.repos, cards, a.id, b.id, 'status');
  expect((await f.repos.tasks.board({ scope: 'mine' })).map((t) => t.id)).toEqual([a.id, b.id]);
});
it('keyboard_move_announces', () => {
  expect(moveAnnouncement('In progress', 1, 5)).toBe('Moved to In progress, position 2 of 5');
});
it('quick_add_with_teammate_goes_to_team_with_toast', async () => {
  const person = await f.repos.people.create({ name: 'Ayşe', handle: 'ayse', isTeamMember: true, createdBy: 'user' });
  mount(<MyTasksPage />);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Add task' }))[0]!);
  const input = screen.getByRole('textbox', { name: 'Task title' });
  fireEvent.change(input, { target: { value: '@ayse Prepare proposal !high' } });
  fireEvent.submit(input.closest('form')!);
  await screen.findByText("Added to Ayşe's tasks");
  expect((await f.repos.tasks.board({ scope: 'team' }))[0]).toMatchObject({
    title: 'Prepare proposal',
    priority: 'high',
    assigneeId: person.id,
  });
  expect(await f.repos.tasks.board({ scope: 'mine' })).toHaveLength(0);
});
it('stale_chip_after_7_days', async () => {
  const person = await f.repos.people.create({ name: 'Ayşe', isTeamMember: true, createdBy: 'user' });
  now -= 8 * 86400000;
  await f.repos.tasks.create({ title: 'Old task', status: 'in_progress', assigneeId: person.id, createdVia: 'board' });
  mount(<TeamPage />);
  expect(await screen.findByText('Stale 8d')).toBeTruthy();
});
it('by_person_shows_empty_member_column', async () => {
  await f.repos.people.create({ name: 'Empty member', isTeamMember: true, createdBy: 'user' });
  mount(<TeamPage />);
  fireEvent.click(await screen.findByRole('tab', { name: 'By person' }));
  expect(await screen.findByRole('region', { name: 'Empty member' })).toBeTruthy();
  expect(await screen.findByText('Drop tasks here')).toBeTruthy();
});
it('done_column_shows_7_days_and_older_button', async () => {
  now -= 9 * 86400000;
  await f.repos.tasks.create({ title: 'Older completed task', status: 'done', createdVia: 'board' });
  now = Date.now();
  mount(<MyTasksPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Show 1 older' }));
  expect(await screen.findByRole('button', { name: 'Older completed task' })).toBeTruthy();
});
it('detail_sheet_edits_write_updates', async () => {
  const task = await f.repos.tasks.create({ title: 'Edit task', createdVia: 'board' });
  mount(<TaskDetailSheet taskId={task.id} onClose={() => {}} />);
  await pick('Status', 'Blocked');
  await waitFor(async () => expect((await f.repos.tasks.get(task.id))?.status).toBe('blocked'));
  await pick('Priority', 'High');
  await waitFor(async () =>
    expect((await f.repos.taskUpdates.list(task.id)).map((u) => u.kind)).toEqual(['created', 'status', 'priority']),
  );
});

it('keyboard_announcement_matches_where_the_card_lands', async () => {
  const [a, b, c] = [
    await f.repos.tasks.create({ title: 'A', createdVia: 'board' }),
    await f.repos.tasks.create({ title: 'B', createdVia: 'board' }),
    await f.repos.tasks.create({ title: 'C', createdVia: 'board' }),
  ];
  const d = await f.repos.tasks.create({ title: 'D', status: 'in_progress', createdVia: 'board' });
  // Down past the last card, up past the first, and into another column.
  for (const [active, over] of [
    [a!.id, c!.id],
    [c!.id, a!.id],
    [b!.id, d.id],
  ] as const) {
    const cards = await f.repos.tasks.board({ scope: 'mine' });
    const said = dropAnnouncement(cards, 'status', statusLabels, active, over);
    await persistBoardDrop(f.repos, cards, active, over, 'status');
    const after = await f.repos.tasks.board({ scope: 'mine' });
    const moved = after.find((t) => t.id === active)!;
    const column = after.filter((t) => t.status === moved.status);
    expect(said).toBe(moveAnnouncement(statusLabels[moved.status], column.indexOf(moved), column.length));
  }
});

it('closing_the_sheet_keeps_unblurred_text_edits', async () => {
  const task = await f.repos.tasks.create({ title: 'Flush task', createdVia: 'board' });
  function Harness() {
    const [open, setOpen] = useState(true);
    return open ? <TaskDetailSheet taskId={task.id} onClose={() => setOpen(false)} /> : null;
  }
  mount(<Harness />);
  const description = await screen.findByRole('textbox', { name: 'Description' });
  fireEvent.change(description, { target: { value: 'Typed, then Escape' } });
  fireEvent.keyDown(description, { key: 'Escape', code: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Description' })).toBeNull());
  await waitFor(async () => expect((await f.repos.tasks.get(task.id))?.bodyMd).toBe('Typed, then Escape'));
});

it('quick_add_header_event_opens_only_first_composer', async () => {
  mount(<MyTasksPage />);
  await screen.findAllByRole('button', { name: 'Add task' });
  fireEvent(window, new CustomEvent('basquiat:quick-add-task'));
  expect(await screen.findAllByRole('textbox', { name: 'Task title' })).toHaveLength(1);
});

it('removing_priority_chip_keeps_token_as_literal_text', async () => {
  mount(<MyTasksPage />);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Add task' }))[0]!);
  const input = screen.getByRole('textbox', { name: 'Task title' });
  fireEvent.change(input, { target: { value: 'Send report !high' } });
  fireEvent.click(screen.getByRole('button', { name: 'Ignore priority' }));
  fireEvent.submit(input.closest('form')!);
  await waitFor(async () =>
    expect((await f.repos.tasks.board({ scope: 'mine' }))[0]).toMatchObject({
      title: 'Send report !high',
      priority: 'normal',
    }),
  );
});

it('keyboard_pickup_exposes_live_instructions_and_cancel', async () => {
  await f.repos.tasks.create({ title: 'Keyboard task', createdVia: 'board' });
  mount(<MyTasksPage />);
  const handle = await screen.findByRole('button', { name: 'Keyboard task' });
  handle.focus();
  fireEvent.keyDown(handle, { code: 'Space', key: ' ' });
  await screen.findByText(/Moved to To do, position/);
  fireEvent.keyDown(document, { code: 'Escape', key: 'Escape' });
  await screen.findByText('Move cancelled');
});
