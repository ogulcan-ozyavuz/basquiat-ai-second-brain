import { normalizeForSearch } from '../../lib/normalize';
const commands = [
  { id: 'new-note', label: 'New note', shortcut: '⌘N' },
  { id: 'new-task', label: 'New task' },
  { id: '/notes', label: 'Go to All notes', shortcut: '⌘1' },
  { id: '/tasks', label: 'Go to My tasks', shortcut: '⌘2' },
  { id: '/team', label: 'Go to Team', shortcut: '⌘3' },
  { id: '/graph', label: 'Go to Graph', shortcut: '⌘4' },
  { id: 'sidebar', label: 'Toggle sidebar', shortcut: '⌘\\' },
  { id: 'panel', label: 'Toggle right panel', shortcut: '⌘.' },
  { id: 'settings', label: 'Settings', shortcut: '⌘,' },
  { id: 'reorganize', label: 'Re-organize this note' },
  { id: 'export', label: 'Export note' },
];
export function paletteCommands(query: string) {
  return commands.filter((command) => normalizeForSearch(command.label).includes(normalizeForSearch(query)));
}
