import { useId, type InputHTMLAttributes } from 'react';
import { cn } from './cn';
export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helper?: string;
  pill?: boolean;
}
export function TextInput({ label, error, helper, pill, id: providedId, className, ...props }: TextInputProps) {
  const generated = useId();
  const id = providedId ?? generated;
  const description = error ?? helper;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {label && (
        <label htmlFor={id} className="font-mono text-mono-label text-fg-3">
          {label}
        </label>
      )}
      <input
        {...props}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={description ? id + '-help' : props['aria-describedby']}
        className={cn(
          'ds-input h-9 min-w-0 border border-line bg-surface px-3 text-body placeholder:text-fg-4',
          pill ? 'rounded-pill' : 'rounded-md',
          className,
        )}
      />
      {description && (
        <p id={id + '-help'} className={cn('text-small', error ? 'text-danger-fg' : 'text-fg-3')}>
          {description}
        </p>
      )}
    </div>
  );
}
