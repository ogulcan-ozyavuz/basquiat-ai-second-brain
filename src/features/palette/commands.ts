import { normalizeForSearch } from '../../lib/normalize';
// Shortcut hints come from the user's keymap (app/keymap.ts) for ids it defines.
const commands = [
  { id: 'new-note', label: 'New note' },
  { id: 'new-task', label: 'New task' },
  { id: '/notes', label: 'Go to All notes' },
  { id: '/tasks', label: 'Go to My tasks' },
  { id: '/team', label: 'Go to Team' },
  { id: '/graph', label: 'Go to Graph' },
  { id: 'sidebar', label: 'Toggle sidebar' },
  { id: 'panel', label: 'Toggle right panel' },
  { id: 'settings', label: 'Settings' },
  { id: 'reorganize', label: 'Re-organize this note' },
  { id: 'export', label: 'Export note' },
];
export function paletteCommands(query: string) {
  return commands.filter((command) => normalizeForSearch(command.label).includes(normalizeForSearch(query)));
}
