import type { PaletteKey } from '../data/types';
export function identityVar(key: PaletteKey): string {
  return `var(--color-id-${key})`;
}
