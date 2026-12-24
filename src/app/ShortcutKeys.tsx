import { Kbd } from '../design';
import { shortcutKeys } from './keymap';

/** A shortcut as one Kbd per key with a 4px gap (DESIGN §5.4). */
export function ShortcutKeys({
  value,
  large = false,
  inverse = false,
}: {
  value: string;
  large?: boolean;
  inverse?: boolean;
}) {
  return (
    <span className="inline-flex gap-1">
      {shortcutKeys(value).map((key, index) => (
        <Kbd key={index} inverse={inverse} className={large ? 'h-8 min-w-8 text-body' : ''}>
          {key}
        </Kbd>
      ))}
    </span>
  );
}
