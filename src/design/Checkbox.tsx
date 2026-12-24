import type { InputHTMLAttributes } from 'react';
import { cn } from './cn';
export function Checkbox({
  label,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string }) {
  return (
    <label className="inline-flex items-center gap-2 text-label">
      <input
        type="checkbox"
        {...props}
        className={cn(
          'ds-checkbox size-4.5 shrink-0 appearance-none rounded-xs border border-line-strong bg-surface checked:border-ink checked:bg-ink disabled:opacity-40',
          className,
        )}
      />
      <span>{label}</span>
    </label>
  );
}
