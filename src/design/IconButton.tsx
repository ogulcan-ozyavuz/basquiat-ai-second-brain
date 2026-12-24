import type { ButtonHTMLAttributes } from 'react';
import { Tooltip } from './Tooltip';
import { cn } from './cn';
export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  shortcut?: string;
  variant?: 'subtle' | 'ghost' | 'obsidian' | 'outline';
  size?: 36 | 32 | 28 | 22;
}
export function IconButton({
  label,
  shortcut,
  size = 36,
  variant = 'subtle',
  className,
  children,
  disabled,
  onClick,
  ...props
}: IconButtonProps) {
  return (
    <Tooltip content={label} shortcut={shortcut}>
      <button
        type="button"
        {...props}
        aria-label={label}
        aria-disabled={disabled || undefined}
        onClick={disabled ? undefined : onClick}
        className={cn(
          'ds-control ds-icon inline-flex shrink-0 items-center justify-center rounded-pill',
          'ds-' + variant,
          className,
        )}
        style={{ width: size, height: size, ...props.style }}
      >
        {children}
      </button>
    </Tooltip>
  );
}
