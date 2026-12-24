import { cn } from './cn';
import { buttonSizes, controlClass, type ButtonProps } from './Button';
import { Spinner } from './Spinner';
export function ObsidianButton({
  size = 'md',
  loading,
  icon,
  children,
  className,
  disabled,
  ...props
}: Omit<ButtonProps, 'variant'>) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(controlClass, buttonSizes[size], 'ds-obsidian relative', className)}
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
