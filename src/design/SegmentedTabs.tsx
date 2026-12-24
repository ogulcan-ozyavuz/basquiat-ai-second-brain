import { useId, useState, useRef, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from './cn';
export interface TabItem {
  value: string;
  label: ReactNode;
  icon?: ReactNode;
  content?: ReactNode;
  disabled?: boolean;
}
export interface SegmentedTabsProps {
  items: TabItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  label: string;
  className?: string;
  tools?: ReactNode;
  children?: ReactNode;
  appearance?: 'tabs' | 'folder' | 'segmented';
}
export function SegmentedTabs({
  items,
  value,
  defaultValue,
  onValueChange,
  label,
  className,
  tools,
  children,
  appearance = 'tabs',
}: SegmentedTabsProps) {
  const [local, setLocal] = useState(defaultValue ?? items.find((i) => !i.disabled)?.value);
  const selected = value ?? local;
  const id = useId();
  const reduced = useReducedMotion();
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const select = (next: string) => {
    setLocal(next);
    onValueChange?.(next);
  };
  const active = items.find((item) => item.value === selected);
  return (
    <div className={cn('ds-tabs min-w-0', 'ds-tabs-' + appearance, className)}>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div role="tablist" aria-label={label} className="ds-tablist flex min-w-0 flex-1 items-center">
          {items.map((item) => (
            <button
              type="button"
              key={item.value}
              ref={(node) => {
                if (node) refs.current.set(item.value, node);
                else refs.current.delete(item.value);
              }}
              id={id + '-tab-' + item.value}
              aria-controls={id + '-panel-' + item.value}
              role="tab"
              aria-selected={selected === item.value}
              disabled={item.disabled}
              tabIndex={selected === item.value ? 0 : -1}
              onClick={() => select(item.value)}
              onKeyDown={(event) => {
                const enabled = items.filter((i) => !i.disabled);
                const current = enabled.findIndex((i) => i.value === item.value);
                let next: TabItem | undefined;
                if (event.key === 'ArrowRight') next = enabled[(current + 1) % enabled.length];
                if (event.key === 'ArrowLeft') next = enabled[(current - 1 + enabled.length) % enabled.length];
                if (event.key === 'Home') next = enabled[0];
                if (event.key === 'End') next = enabled[enabled.length - 1];
                if (next) {
                  event.preventDefault();
                  select(next.value);
                  refs.current.get(next.value)?.focus();
                }
              }}
              className="ds-control ds-tab relative inline-flex min-w-0 items-center justify-center gap-2 whitespace-nowrap px-4 text-label"
            >
              {selected === item.value && (
                <motion.span
                  aria-hidden="true"
                  layoutId={reduced ? undefined : id + '-indicator'}
                  className="ds-tab-indicator absolute inset-0"
                  transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 32, mass: 0.9 }}
                />
              )}
              <span className="relative inline-flex items-center gap-2">
                {item.icon}
                {item.label}
              </span>
            </button>
          ))}
        </div>
        {tools && <div className="flex shrink-0 items-center">{tools}</div>}
      </div>
      {active && (
        <div
          role="tabpanel"
          tabIndex={0}
          id={id + '-panel-' + active.value}
          aria-labelledby={id + '-tab-' + active.value}
          className="ds-tabpanel"
        >
          {active.content ?? children}
        </div>
      )}
    </div>
  );
}
