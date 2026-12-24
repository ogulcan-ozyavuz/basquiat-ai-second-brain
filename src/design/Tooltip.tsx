import * as Primitive from '@radix-ui/react-tooltip';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { Kbd } from './Kbd';
export function TooltipProvider(props: ComponentProps<typeof Primitive.Provider>) {
  return <Primitive.Provider delayDuration={600} skipDelayDuration={600} {...props} />;
}
export function Tooltip({
  children,
  content,
  shortcut,
  side = 'bottom',
}: {
  children: ReactElement;
  content: ReactNode;
  shortcut?: string;
  side?: 'top' | 'right' | 'bottom' | 'left';
}) {
  return (
    <Primitive.Root>
      <Primitive.Trigger asChild>{children}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          side={side}
          sideOffset={6}
          className="ds-overlay z-50 flex items-center gap-2 rounded-sm bg-ink px-2 py-1.5 text-caption text-fg-inverse shadow-e2"
        >
          {content}
          {shortcut && <Kbd inverse>{shortcut}</Kbd>}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
