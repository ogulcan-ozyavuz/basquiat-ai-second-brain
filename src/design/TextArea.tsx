import { useId, type TextareaHTMLAttributes } from 'react';
import { cn } from './cn';
export function TextArea({
  label,
  error,
  helper,
  id: providedId,
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  error?: string;
  helper?: string;
}) {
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
      <textarea
        {...props}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={description ? id + '-help' : props['aria-describedby']}
        className={cn(
          'ds-input min-h-24 rounded-md border border-line bg-surface px-3 py-2 text-body placeholder:text-fg-4',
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
