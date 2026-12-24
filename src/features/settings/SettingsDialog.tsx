import * as Dialog from '@radix-ui/react-dialog';
import { Settings2, Keyboard, Sparkles, Tags, Users, Mic, Database, X } from 'lucide-react';
import type { SettingsSection } from '../../app/context';
import { GeneralSection } from './GeneralSection';
import { AiSection } from './AiSection';
import { CategoriesSection } from './CategoriesSection';
import { TeamSection } from './TeamSection';
import { DataSection } from './DataSection';
import { ShortcutsSection } from './ShortcutsSection';
import { WisprSection } from './WisprSection';

const sections = [
  { id: 'general', label: 'General', icon: Settings2, component: GeneralSection },
  { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard, component: ShortcutsSection },
  { id: 'ai', label: 'AI', icon: Sparkles, component: AiSection },
  { id: 'categories', label: 'Categories', icon: Tags, component: CategoriesSection },
  { id: 'team', label: 'Team', icon: Users, component: TeamSection },
  { id: 'wispr', label: 'Wispr Flow', icon: Mic, component: WisprSection },
  { id: 'data', label: 'Data', icon: Database, component: DataSection },
] as const;
export function SettingsDialog({
  section,
  onSectionChange,
  onClose,
}: {
  section: SettingsSection;
  onSectionChange(section: SettingsSection): void;
  onClose(): void;
}) {
  const current = sections.find((item) => item.id === section) ?? sections[0];
  const Content = current.component;
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/18 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby={undefined}
          tabIndex={-1}
          // Focus the dialog itself: auto-focusing the first nav item left a ring on "General" (DESIGN §6.17).
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          className="fixed left-1/2 top-1/2 z-50 flex h-150 max-h-[90vh] w-180 max-w-[calc(100vw-48px)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl border border-line bg-surface shadow-e3 outline-none"
        >
          <aside className="flex w-50 shrink-0 flex-col border-r border-line bg-subtle/50 p-4">
            <p className="mb-6 px-3 pt-3 text-heading">Settings</p>
            <nav aria-label="Settings sections" className="space-y-1">
              {sections.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  aria-current={item.id === section ? 'page' : undefined}
                  onClick={() => onSectionChange(item.id)}
                  className={`ds-control flex h-9 w-full items-center gap-2.5 rounded-pill px-3 text-label ${item.id === section ? 'bg-pressed text-fg' : 'text-fg-2 hover:bg-hover'}`}
                >
                  <item.icon size={16} strokeWidth={1.75} />
                  {item.label}
                </button>
              ))}
            </nav>
            <p className="mt-auto px-3 text-caption text-fg-3">
              Basquiat
              <br />
              Think in fragments.
            </p>
          </aside>
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sky-surface flex h-24 shrink-0 items-center justify-between px-7">
              <Dialog.Title className="text-title-lg">{current.label}</Dialog.Title>
              <Dialog.Close
                aria-label="Close settings"
                className="ds-control flex size-7 items-center justify-center rounded-pill bg-surface/65"
              >
                <X size={16} strokeWidth={1.75} />
              </Dialog.Close>
            </header>
            <div className="min-h-0 flex-1 overflow-auto p-6">
              <Content key={current.id} />
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
