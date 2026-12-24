import { forwardRef, useEffect, useId, useImperativeHandle, useState } from 'react';
import { ReactRenderer } from '@tiptap/react';
import type { SuggestionOptions } from '@tiptap/suggestion';
import type { PersonRef } from '../../data/types';
import type { NoteSuggestion } from './types';
import { titleKey } from './markdown';

export type SuggestionItem = PersonRef | NoteSuggestion;
type MenuHandle = { onKeyDown(event: KeyboardEvent): boolean };
type MenuProps = { items: SuggestionItem[]; command(item: SuggestionItem): void; loading?: boolean };

export const SuggestionMenu = forwardRef<MenuHandle, MenuProps>(function SuggestionMenu(
  { items, command, loading = false },
  ref,
) {
  const [selected, setSelected] = useState(0);
  const id = useId();
  useEffect(() => setSelected(0), [items]);
  const index = Math.min(selected, Math.max(0, items.length - 1));
  useImperativeHandle(
    ref,
    () => ({
      onKeyDown(event) {
        if (event.isComposing) return false;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          setSelected((previous) =>
            items.length ? (previous + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length : 0,
          );
          return true;
        }
        if ((event.key === 'Enter' || event.key === 'Tab') && items[index]) {
          command(items[index]);
          return true;
        }
        return false;
      },
    }),
    [items, index, command],
  );
  const counts = new Map<string, number>();
  for (const item of items)
    if ('title' in item) counts.set(titleKey(item.title), (counts.get(titleKey(item.title)) ?? 0) + 1);
  return (
    <div
      className="editor-suggestions min-w-[200px] rounded-lg border border-line bg-surface p-[6px] shadow-e2"
      role="listbox"
      aria-label="Suggestions"
      aria-busy={loading}
      aria-activedescendant={items[index] ? `${id}-${index}` : undefined}
    >
      {items.map((item, at) => (
        <button
          type="button"
          role="option"
          id={`${id}-${at}`}
          key={item.id}
          aria-selected={at === index}
          tabIndex={-1}
          className={`editor-suggestion-item flex h-[34px] w-full items-center gap-[10px] rounded-sm px-[10px] text-label text-fg ${at === index ? 'bg-subtle' : 'hover:bg-subtle'}`}
          onMouseEnter={() => setSelected(at)}
          onMouseDown={(event) => {
            event.preventDefault();
            command(item);
          }}
        >
          <span className="truncate">{'name' in item ? item.name : item.title}</span>
          {'handle' in item && <span className="text-small text-fg-3">@{item.handle}</span>}
          {'title' in item && (counts.get(titleKey(item.title)) ?? 0) > 1 && (
            <time
              className="ml-auto whitespace-nowrap font-mono text-caption text-fg-3"
              dateTime={new Date(item.updatedAt).toISOString()}
            >
              {new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(item.updatedAt)}
            </time>
          )}
        </button>
      ))}
      {!items.length && (
        <div role="status" className="px-[10px] py-[8px] text-small text-fg-3">
          {loading ? 'Loading…' : 'No matches'}
        </div>
      )}
    </div>
  );
});

/** Uses TipTap 3's managed mount so the popup follows scroll and viewport edges. */
export function suggestionRenderer(): NonNullable<SuggestionOptions<SuggestionItem, SuggestionItem>['render']> {
  return () => {
    let component: ReactRenderer<MenuHandle> | undefined;
    let unmount: (() => void) | undefined;
    return {
      onStart(props) {
        component = new ReactRenderer(SuggestionMenu, { editor: props.editor, props });
        unmount = props.mount(component.element);
      },
      onUpdate(props) {
        component?.updateProps(props);
      },
      onKeyDown({ event }) {
        return component?.ref?.onKeyDown(event) ?? false;
      },
      onExit() {
        unmount?.();
        component?.destroy();
        component = undefined;
      },
    };
  };
}
