import { extendTailwindMerge } from 'tailwind-merge';

// Our @theme token names (tokens.css). Registering them lets a caller's override win over a primitive's
// base class (e.g. Chip `h-7` + `h-6`, Kbd `rounded-xs` + `rounded-pill`) and keeps `text-small` (size)
// from being merged away against `text-fg-2` (color).
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        'display',
        'title-lg',
        'title',
        'heading',
        'body-lg',
        'body',
        'label',
        'small',
        'caption',
        'mono-label',
        'mono-num',
      ],
      radius: ['xs', 'sm', 'md', 'lg', 'xl', '2xl', 'pill'],
      shadow: ['e1', 'e2', 'e3', 'inset-track', 'obsidian'],
    },
  },
});

/** Joins class names; later Tailwind utilities override earlier ones of the same property. */
export function cn(...values: (string | false | null | undefined)[]): string {
  return twMerge(values.filter(Boolean).join(' '));
}
