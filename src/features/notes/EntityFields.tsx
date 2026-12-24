import { useEffect, useRef, useState } from 'react';
import { PALETTE, type PaletteKey } from '../../data/types';
import { identityVar, toast } from '../../design';
export function EntityField({
  value,
  label,
  onSave,
  title = false,
  multiline = false,
}: {
  value: string;
  label: string;
  onSave: (value: string) => Promise<unknown>;
  title?: boolean;
  multiline?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const dirty = useRef(false);
  const current = useRef(value);
  const saveRef = useRef(onSave);
  saveRef.current = onSave;
  useEffect(() => {
    if (!dirty.current) {
      setDraft(value);
      current.current = value;
    }
  }, [value]);
  async function save() {
    if (!dirty.current) return;
    const value = current.current;
    try {
      await saveRef.current(value);
      if (current.current === value) dirty.current = false;
    } catch (error) {
      toast({ message: String(error), tone: 'warning' });
    }
  }
  useEffect(
    () => () => {
      if (dirty.current)
        void saveRef.current(current.current).catch((error) => toast({ message: String(error), tone: 'warning' }));
    },
    [],
  );
  const props = {
    'aria-label': label,
    value: draft,
    placeholder: label,
    className: `ds-control w-full min-w-0 rounded-xs border-0 bg-transparent outline-none ${title ? 'text-title-lg text-fg' : 'text-body text-fg-2'}`,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      dirty.current = true;
      current.current = e.target.value;
      setDraft(e.target.value);
    },
    onBlur: () => {
      void save();
    },
  };
  return multiline ? (
    <textarea {...props} rows={2} className={`${props.className} resize-none`} />
  ) : (
    <input
      {...props}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}
export function EntityColor({ value, onChange }: { value: PaletteKey; onChange: (value: PaletteKey) => void }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Identity color">
      {PALETTE.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={`${color} color`}
          aria-pressed={value === color}
          onClick={() => onChange(color)}
          className={`ds-control flex size-7 items-center justify-center rounded-pill ${value === color ? 'border border-line-strong' : 'hover:bg-hover'}`}
        >
          <span className="size-3 rounded-pill" style={{ background: identityVar(color) }} />
        </button>
      ))}
    </div>
  );
}
