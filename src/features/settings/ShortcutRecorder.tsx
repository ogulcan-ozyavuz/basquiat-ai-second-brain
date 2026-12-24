import { useState, type KeyboardEvent } from 'react';
import { Kbd } from '../../design';
export function ShortcutKeys({ value, large = false }: { value: string; large?: boolean }) {
  const symbols: Record<string, string> = { Control: '⌃', Alt: '⌥', Super: '⌘', Meta: '⌘', Shift: '⇧' };
  return (
    <span className="inline-flex gap-1">
      {value.split('+').map((key, index) => (
        <Kbd key={index} className={large ? 'h-8 min-w-8 text-body' : ''}>
          {symbols[key] ?? key}
        </Kbd>
      ))}
    </span>
  );
}
export function ShortcutRecorder({
  label,
  value,
  onRecord,
  disabled,
}: {
  label: string;
  value: string;
  onRecord(value: string): Promise<void>;
  disabled?: boolean;
}) {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState('');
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
    const key = /^(Key[A-Z]|Digit[0-9])$/.test(event.code)
      ? event.code.replace(/^(Key|Digit)/, '')
      : event.key === ' '
        ? 'Space'
        : event.key.length === 1
          ? event.key.toUpperCase()
          : event.key;
    const accelerator = [
      ...(event.ctrlKey ? ['Control'] : []),
      ...(event.altKey ? ['Alt'] : []),
      ...(event.metaKey ? ['Super'] : []),
      ...(event.shiftKey ? ['Shift'] : []),
      key,
    ].join('+');
    setError('');
    setRecording(false);
    await onRecord(accelerator);
  }
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-4">
        <span className="text-label">{label}</span>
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
          className="ds-control min-h-9 rounded-pill border border-line px-3 py-1.5"
        >
          {recording ? <span className="text-small text-fg-3">Press keys…</span> : <ShortcutKeys value={value} />}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-small text-danger-fg">
          {error}
        </p>
      )}
    </div>
  );
}
