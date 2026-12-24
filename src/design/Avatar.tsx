import type { CSSProperties } from 'react';
import type { PaletteKey } from '../data/types';
import { identityVar } from './identity';
import { cn } from './cn';
export interface AvatarProps {
  name: string;
  color?: PaletteKey;
  size?: 16 | 20 | 24 | 28 | 32 | 40;
  src?: string;
  me?: boolean;
  className?: string;
}
export function Avatar({ name, color = 'violet', size = 32, src, me, className }: AvatarProps) {
  const initials = name
    .trim()
    .split(/\s+/)
    .map((word) => Array.from(word)[0])
    .slice(0, 2)
    .join('')
    .toLocaleUpperCase('tr');
  return (
    <span
      role="img"
      aria-label={name}
      className={cn(
        'ds-avatar inline-flex shrink-0 items-center justify-center overflow-hidden rounded-pill font-semibold',
        me && 'ds-avatar-me',
        className,
      )}
      style={
        {
          '--identity': identityVar(color),
          width: size,
          height: size,
          fontSize: size * 0.4,
        } as CSSProperties
      }
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : initials}
    </span>
  );
}
