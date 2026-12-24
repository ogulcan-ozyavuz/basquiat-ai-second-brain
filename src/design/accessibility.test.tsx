// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Button, Dialog, IconButton, Menu, ResizeHandle, TextInput, TooltipProvider } from './index';
afterEach(cleanup);
test('disabled_icon_is_focusable_but_never_activates', () => {
  let invoked = false;
  render(
    <TooltipProvider>
      <IconButton
        label="Unavailable"
        disabled
        onClick={() => {
          invoked = true;
        }}
      >
        X
      </IconButton>
    </TooltipProvider>,
  );
  const button = screen.getByRole('button', { name: 'Unavailable' });
  button.focus();
  fireEvent.click(button);
  expect(document.activeElement).toBe(button);
  expect(invoked).toBe(false);
});
test('search_menu_folds_turkish_and_suppresses_duplicate_creation', () => {
  render(
    <Menu
      defaultOpen
      searchable
      trigger={<Button>People</Button>}
      items={[
        { value: 'ipek', label: 'İpek Şahin' },
        { value: 'ayse', label: 'Ayşe Kaya' },
      ]}
      onCreate={() => {
        throw new Error('Duplicate creation');
      }}
    />,
  );
  fireEvent.change(screen.getByRole('textbox', { name: 'Search menu' }), {
    target: { value: 'ipek sahin' },
  });
  expect(screen.getByRole('menuitem', { name: 'İpek Şahin' })).toBeDefined();
  expect(screen.queryByRole('menuitem', { name: 'Ayşe Kaya' })).toBeNull();
  expect(screen.queryByRole('menuitem', { name: /Create/ })).toBeNull();
});
test('resize_keyboard_clamps_at_boundaries', () => {
  let width = 640;
  render(
    <ResizeHandle
      value={640}
      onValueChange={(next) => {
        width = next;
      }}
    />,
  );
  fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowLeft' });
  expect(width).toBe(640);
  fireEvent.keyDown(screen.getByRole('separator'), { key: 'Home' });
  expect(width).toBe(360);
});
test('field_error_is_connected_to_input', () => {
  render(<TextInput label="Name" error="A name is required" />);
  const input = screen.getByRole('textbox', { name: 'Name' });
  expect(input.getAttribute('aria-invalid')).toBe('true');
  expect(document.getElementById(input.getAttribute('aria-describedby')!)?.textContent).toBe('A name is required');
});
test('dialog_has_accessible_name_description_and_escape_close', async () => {
  render(
    <Dialog title="Create project" description="Keep notes together" trigger={<Button>Open</Button>}>
      <TextInput label="Project name" />
    </Dialog>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Open' }));
  const dialog = await screen.findByRole('dialog', { name: 'Create project' });
  expect(document.getElementById(dialog.getAttribute('aria-describedby')!)?.textContent).toBe('Keep notes together');
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
});
