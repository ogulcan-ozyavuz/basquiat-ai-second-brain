import { useState, type ReactNode } from 'react';
import { Banner, identityVar, Popover } from '../../design';
import { PALETTE, type PaletteKey } from '../../data/types';

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
export function useSettingsAction() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<unknown>) {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  return { error, busy, run, errorBanner: error ? <Banner tone="danger">{error}</Banner> : null };
}
export function Field({ label, children, help }: { label: string; children: ReactNode; help?: string }) {
  return (
    <div className="space-y-2">
      <h3 className="font-mono text-mono-label text-fg-3">{label}</h3>
      {children}
      {help && <p className="text-small text-fg-3">{help}</p>}
    </div>
  );
}
export const selectClass = 'ds-input h-9 w-full rounded-md border border-line bg-surface px-3 text-body';
export function ColorPicker({
  value,
  label,
  onChange,
}: {
  value: PaletteKey;
  label: string;
  onChange(color: PaletteKey): void;
}) {
  return (
    <Popover
      label={label}
      trigger={
        <button
          type="button"
          aria-label={label}
          className="ds-control flex size-8 shrink-0 items-center justify-center rounded-pill"
        >
          <span className="size-5 rounded-pill" style={{ background: identityVar(value) }} />
        </button>
      }
    >
      <div className="grid grid-cols-4 gap-3" role="group" aria-label="Identity color">
        {PALETTE.map((color) => (
          <button
            type="button"
            key={color}
            aria-label={color}
            aria-pressed={color === value}
            className="ds-control size-6 rounded-pill aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-ink"
            style={{ background: identityVar(color) }}
            onClick={() => onChange(color)}
          />
        ))}
      </div>
    </Popover>
  );
}
