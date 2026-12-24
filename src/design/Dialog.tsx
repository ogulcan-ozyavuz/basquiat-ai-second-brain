import * as Primitive from '@radix-ui/react-dialog';
import { motion, useReducedMotion } from 'motion/react';
import type { ReactElement, ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from './cn';
export interface DialogProps {
  trigger?: ReactElement;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  size?: 'sm' | 'lg';
}
export function Dialog({
  trigger,
  title,
  description,
  children,
  footer,
  open,
  onOpenChange,
  size = 'sm',
}: DialogProps) {
  const reduced = useReducedMotion();
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>}
      <Primitive.Portal>
        <Primitive.Overlay className="ds-overlay fixed inset-0 z-50 bg-black/18 backdrop-blur-[2px]" />
        <Primitive.Content asChild aria-describedby={description ? undefined : undefined}>
          <motion.div
            initial={{ opacity: 0, scale: reduced ? 1 : 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: reduced ? 0.12 : 0.28 }}
            className={cn(
              'fixed top-1/2 left-1/2 z-50 max-h-[90vh] max-w-[calc(100vw-48px)] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-xl border border-line bg-surface p-6 shadow-e3',
              size === 'lg' ? 'w-180' : 'w-120',
            )}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <Primitive.Title className="text-title">{title}</Primitive.Title>
                {description && (
                  <Primitive.Description className="mt-2 text-body text-fg-2">{description}</Primitive.Description>
                )}
              </div>
              <Primitive.Close
                aria-label="Close dialog"
                className="ds-control flex size-7 items-center justify-center rounded-pill bg-subtle"
              >
                <X size={16} strokeWidth={1.75} />
              </Primitive.Close>
            </div>
            {children}
            {footer && <footer className="mt-6 flex justify-end gap-2.5">{footer}</footer>}
          </motion.div>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
