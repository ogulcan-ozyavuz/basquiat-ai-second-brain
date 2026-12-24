// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import {
  FolderTabs,
  IconButton,
  Menu,
  ResizeHandle,
  SectionCard,
  SegmentedTabs,
  Toaster,
  toast,
  TooltipProvider,
} from './index';
afterEach(cleanup);
const items = [
  { value: 'note', label: 'Note', content: 'Note body' },
  { value: 'summary', label: 'Summary', content: 'Summary body' },
  { value: 'tasks', label: 'Tasks', content: 'Tasks body' },
];
test('segmented_tabs_arrow_keys_move_selection', () => {
  render(<SegmentedTabs items={items} defaultValue="note" label="Note sections" />);
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Note' }), { key: 'ArrowRight' });
  expect(screen.getByRole('tab', { name: 'Summary' }).getAttribute('aria-selected')).toBe('true');
  expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Summary' }));
  expect(screen.getByRole('tabpanel').textContent).toBe('Summary body');
  fireEvent.keyDown(document.activeElement!, { key: 'End' });
  expect(screen.getByRole('tab', { name: 'Tasks' }).getAttribute('aria-selected')).toBe('true');
});
test('folder_tabs_set_aria_selected', () => {
  render(<FolderTabs items={items} defaultValue="note" label="Context" />);
  fireEvent.click(screen.getByRole('tab', { name: 'Tasks' }));
  expect(screen.getByRole('tab', { name: 'Note' }).getAttribute('aria-selected')).toBe('false');
  expect(screen.getByRole('tab', { name: 'Tasks' }).getAttribute('aria-selected')).toBe('true');
});
test('icon_button_has_aria_label_and_tooltip', async () => {
  render(
    <TooltipProvider delayDuration={0}>
      <IconButton label="Export note">X</IconButton>
    </TooltipProvider>,
  );
  fireEvent.focus(screen.getByRole('button', { name: 'Export note' }));
  expect((await screen.findByRole('tooltip')).textContent).toBe('Export note');
});
test('toast_undo_calls_action_and_dismisses', () => {
  let restored = false;
  render(<Toaster />);
  act(() => {
    toast({
      message: 'Note moved to trash',
      action: {
        label: 'Undo',
        onAction: () => {
          restored = true;
        },
      },
    });
  });
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(restored).toBe(true);
  expect(screen.queryByText('Note moved to trash')).toBeNull();
});
test('searchable_menu_filters_and_offers_create', async () => {
  let created = '';
  render(
    <Menu
      defaultOpen
      trigger={<button>Categories</button>}
      searchable
      items={[
        { value: 'work', label: 'Work' },
        { value: 'ideas', label: 'Ideas' },
      ]}
      onCreate={(query) => {
        created = query;
      }}
    />,
  );
  fireEvent.change(await screen.findByRole('textbox', { name: 'Search menu' }), {
    target: { value: 'Learn' },
  });
  expect(screen.queryByRole('menuitem', { name: 'Work' })).toBeNull();
  fireEvent.click(screen.getByRole('menuitem', { name: "Create 'Learn'" }));
  expect(created).toBe('Learn');
});
test('section_card_toggles_aria_expanded', () => {
  render(<SectionCard title="Summary">Private content</SectionCard>);
  const toggle = screen.getByRole('button', { name: 'Summary' });
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByRole('region')).toBeNull();
});
test('resize_handle_double_click_resets', () => {
  const change = vi.fn();
  render(<ResizeHandle value={500} onValueChange={change} />);
  fireEvent.doubleClick(screen.getByRole('separator'));
  expect(change).toHaveBeenLastCalledWith(440);
  fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowLeft' });
  expect(change).toHaveBeenLastCalledWith(510);
});
test('controlled_tabs_skip_disabled_options', () => {
  function Controlled() {
    const [value, set] = useState('note');
    return (
      <SegmentedTabs
        label="Sections"
        items={[items[0], { ...items[1], disabled: true }, items[2]]}
        value={value}
        onValueChange={set}
      />
    );
  }
  render(<Controlled />);
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Note' }), { key: 'ArrowRight' });
  expect(screen.getByRole('tab', { name: 'Tasks' }).getAttribute('aria-selected')).toBe('true');
});
