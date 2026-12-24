import { cn } from './cn';
export function Divider({ vertical, className }: { vertical?: boolean; className?: string }) {
  return (
    <div
      role="separator"
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      className={cn(vertical ? 'mx-3 h-3.5 w-px bg-line' : 'h-px w-full bg-line-subtle', className)}
    />
  );
}
