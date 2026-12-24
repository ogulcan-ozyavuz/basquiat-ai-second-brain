import * as Primitive from '@radix-ui/react-switch';
import { useId, type ComponentProps } from 'react';
import { cn } from './cn';
export function Switch({
  label,
  className,
  id: providedId,
  ...props
}: ComponentProps<typeof Primitive.Root> & { label: string }) {
  const id = useId();
  return (
    <div className="inline-flex items-center gap-2">
      <Primitive.Root
        {...props}
        id={providedId ?? id}
        className={cn(
          'ds-switch relative h-5.5 w-9 shrink-0 rounded-pill bg-pressed data-[state=checked]:bg-ink disabled:opacity-40',
          className,
        )}
      >
        <Primitive.Thumb className="block size-4.5 translate-x-0.5 rounded-pill bg-surface shadow-e1 data-[state=checked]:translate-x-4" />
      </Primitive.Root>
      <label htmlFor={providedId ?? id} className="text-label">
        {label}
      </label>
    </div>
  );
}
