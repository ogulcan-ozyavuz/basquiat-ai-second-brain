import type { InputHTMLAttributes } from 'react';
import { cn } from './cn';
export function Radio({
  label,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string }) {
  return (
    <label className="inline-flex items-center gap-2 text-label">
      <input
        type="radio"
        {...props}
        className={cn(
          'ds-radio size-4.5 shrink-0 appearance-none rounded-pill border border-line-strong bg-surface checked:border-ink disabled:opacity-40',
          className,
        )}
      />
      <span>{label}</span>
    </label>
  );
}
