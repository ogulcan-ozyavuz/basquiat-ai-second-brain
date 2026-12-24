import { useState, type KeyboardEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import { IconButton } from '../../design';
import { normalizeKey } from '../../app/keymap';
import { ShortcutKeys } from '../../app/ShortcutKeys';
import { errorText } from './controls';

/**
 * Click → "Press keys…" → the next key combination is checked by `validate`, then saved by `onRecord`.
 * Problems show inline under the row (DESIGN §8.7). Esc cancels; Tab leaves without recording.
 */
export function ShortcutRecorder({
  label,
  value,
  onRecord,
  validate,
  onReset,
  disabled,
}: {
  label: string;
  value: string;
  onRecord(value: string): Promise<void>;
  validate?(value: string): string | null;
  /** Shown only when the shortcut differs from its default. */
  onReset?(): Promise<void>;
  disabled?: boolean;
}) {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState('');
  async function save(action: () => Promise<void>) {
    try {
      await action();
    } catch (cause) {
      setError(errorText(cause));
    }
  }
  async function record(event: KeyboardEvent<HTMLButtonElement>) {
    if (!recording) return;
    if (event.key === 'Tab') {
      setRecording(false);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      setRecording(false);
      setError('');
      return;
    }
    if (['Control', 'Alt', 'Meta', 'Shift'].includes(event.key)) return;
    if (!(event.ctrlKey || event.altKey || event.metaKey)) {
      setError('Use Control, Option, or Command with a key.');
      return;
    }
    // Letters and digits by physical key, so ⌥ (which types other characters) doesn't change the shortcut.
    const key = /^(Key[A-Z]|Digit[0-9])$/.test(event.code)
      ? event.code.replace(/^(Key|Digit)/, '')
      : normalizeKey(event.key);
    const accelerator = [
      ...(event.ctrlKey ? ['Control'] : []),
      ...(event.altKey ? ['Alt'] : []),
      ...(event.metaKey ? ['Super'] : []),
      ...(event.shiftKey ? ['Shift'] : []),
      key,
    ].join('+');
    setRecording(false);
    const problem = validate?.(accelerator);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    await save(() => onRecord(accelerator));
  }
  return (
    <div className="space-y-1.5">
      <div className="flex min-h-9 items-center justify-between gap-4">
        <span className="text-label">{label}</span>
        <div className="flex items-center gap-1">
          {onReset && (
            <IconButton
              label={`Reset ${label} shortcut`}
              variant="ghost"
              size={28}
              disabled={disabled}
              onClick={() => {
                setError('');
                void save(onReset);
              }}
            >
              <RotateCcw size={14} strokeWidth={1.75} />
            </IconButton>
          )}
          <button
            type="button"
            disabled={disabled}
            aria-label={`Record ${label} shortcut`}
            onClick={() => {
              setRecording(true);
              setError('');
            }}
            onBlur={() => setRecording(false)}
            onKeyDown={record}
            className={`ds-control min-h-9 min-w-24 rounded-pill border px-3 py-1.5 ${recording ? 'border-ink-700 bg-surface' : 'border-line hover:bg-hover'}`}
          >
            {recording ? <span className="text-small text-fg-3">Press keys…</span> : <ShortcutKeys value={value} />}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-small text-danger-fg">
          {error}
        </p>
      )}
    </div>
  );
}
