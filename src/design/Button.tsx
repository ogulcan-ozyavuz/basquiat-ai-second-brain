import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';
import { Spinner } from './Spinner';
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'secondary' | 'subtle' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: ReactNode;
}
export const controlClass =
  'ds-control inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-pill text-label disabled:cursor-not-allowed disabled:bg-pressed disabled:text-fg-4';
export const buttonSizes = {
  sm: 'h-7 px-3 text-small font-medium',
  md: 'h-9 px-4',
  lg: 'h-10 px-5',
};
export function Button({
  variant = 'secondary',
  size = 'md',
  loading,
  icon,
  children,
  className,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(controlClass, buttonSizes[size], 'ds-button', 'ds-' + variant, className)}
    >
      <span className={cn('inline-flex items-center gap-2', loading && 'invisible')}>
        {icon}
        {children}
      </span>
      {loading && (
        <span className="absolute">
          <Spinner />
        </span>
      )}
    </button>
  );
}
