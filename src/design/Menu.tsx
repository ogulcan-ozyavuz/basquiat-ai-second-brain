import * as Primitive from '@radix-ui/react-dropdown-menu';
import { useRef, useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { normalizeForSearch } from '../lib/normalize';
import { cn } from './cn';
export interface MenuOption {
  value: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  destructive?: boolean;
  onSelect?: () => void;
}
export interface MenuProps {
  trigger: ReactElement;
  children?: ReactNode;
  items?: MenuOption[];
  searchable?: boolean;
  onCreate?: (query: string) => void;
  onSelect?: (value: string) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}
export function Menu({
  trigger,
  children,
  items = [],
  searchable,
  onCreate,
  onSelect,
  open,
  defaultOpen,
  onOpenChange,
}: MenuProps) {
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const normalized = normalizeForSearch(query);
  const filtered = items.filter((item) => normalizeForSearch(item.label).includes(normalized));
  return (
    <Primitive.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={(next) => {
        if (!next) setQuery('');
        onOpenChange?.(next);
      }}
    >
      <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          sideOffset={6}
          className="ds-overlay z-50 min-w-50 rounded-lg border border-line bg-surface p-1.5 shadow-e2"
          onCloseAutoFocus={() => setQuery('')}
          onKeyDown={(event) => {
            if (
              searchable &&
              event.target === input.current &&
              event.key !== 'Escape' &&
              event.key !== 'Tab' &&
              event.key !== 'ArrowDown'
            )
              event.stopPropagation();
          }}
        >
          {searchable && (
            <input
              ref={input}
              autoFocus
              aria-label="Search menu"
              placeholder="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  (
                    e.currentTarget.parentElement?.querySelector(
                      '[role=menuitem]:not([data-disabled])',
                    ) as HTMLElement | null
                  )?.focus();
                }
              }}
              className="h-8 w-full rounded-sm px-2.5 text-body placeholder:text-fg-4"
            />
          )}
          {filtered.map((item) => (
            <MenuItem
              key={item.value}
              disabled={item.disabled}
              destructive={item.destructive}
              onSelect={() => {
                item.onSelect?.();
                onSelect?.(item.value);
              }}
            >
              {item.icon}
              {item.label}
            </MenuItem>
          ))}
          {children}
          {searchable &&
            normalized &&
            onCreate &&
            !items.some((item) => normalizeForSearch(item.label) === normalized) && (
              <MenuItem onSelect={() => onCreate(query.trim())}>
                <Plus size={16} strokeWidth={1.75} />
                {"Create '" + query.trim() + "'"}
              </MenuItem>
            )}
          {searchable && !filtered.length && !onCreate && (
            <div className="px-2.5 py-2 text-small text-fg-3">No matches</div>
          )}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
export function MenuItem({
  destructive,
  className,
  ...props
}: ComponentProps<typeof Primitive.Item> & { destructive?: boolean }) {
  return (
    <Primitive.Item
      {...props}
      className={cn(
        'ds-menu-item flex h-8.5 cursor-default items-center gap-2.5 rounded-sm px-2.5 text-label data-[highlighted]:bg-subtle data-[disabled]:text-fg-4',
        destructive ? 'text-danger-fg' : 'text-fg',
        className,
      )}
    />
  );
}
export function MenuSeparator() {
  return <Primitive.Separator className="my-1.5 h-px bg-line-subtle" />;
}
export function MenuLabel(props: ComponentProps<typeof Primitive.Label>) {
  return (
    <Primitive.Label
      {...props}
      className={cn('flex h-7 items-center px-2.5 font-mono text-mono-label text-fg-4', props.className)}
    />
  );
}
