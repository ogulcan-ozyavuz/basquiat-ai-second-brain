import { useEffect, useState, useSyncExternalStore } from 'react';
import { Check, CircleAlert, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Kbd } from './Kbd';
export interface ToastOptions {
  message: string;
  tone?: 'success' | 'warning' | 'neutral';
  action?: { label: string; onAction: () => void };
  duration?: number;
}
interface ToastRecord extends ToastOptions {
  id: number;
}
let nextId = 0;
let records: ToastRecord[] = [];
const listeners = new Set<() => void>();
function emit() {
  listeners.forEach((listener) => listener());
}
function dismiss(id: number) {
  records = records.filter((record) => record.id !== id);
  emit();
}
export function toast(options: ToastOptions): () => void {
  const id = ++nextId;
  records = [...records, { ...options, id }].slice(-3);
  emit();
  return () => dismiss(id);
}
function ToastItem({ item }: { item: ToastRecord }) {
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => dismiss(item.id), item.duration ?? (item.action ? 8000 : 5000));
    return () => clearTimeout(timer);
  }, [item, paused]);
  return (
    <motion.div
      role="status"
      initial={{ opacity: 0, y: reduced ? 0 : 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0.12 : 0.28 }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false);
      }}
      className="pointer-events-auto flex items-center gap-2 rounded-md bg-ink py-2.5 pr-3 pl-3.5 text-label text-fg-inverse shadow-e2"
    >
      {item.tone === 'success' && <Check size={16} strokeWidth={1.75} className="text-id-emerald" />}
      {item.tone === 'warning' && <CircleAlert size={16} strokeWidth={1.75} className="text-id-amber" />}
      <span>{item.message}</span>
      {item.action && (
        <>
          <button
            type="button"
            onClick={() => {
              try {
                item.action?.onAction();
              } finally {
                dismiss(item.id);
              }
            }}
            className="ds-control rounded-xs px-2 font-semibold hover:underline"
          >
            {item.action.label}
          </button>
          {item.action.label === 'Undo' && <Kbd inverse>⌘Z</Kbd>}
        </>
      )}
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => dismiss(item.id)}
        className="ds-control rounded-pill p-1"
      >
        <X size={14} strokeWidth={1.75} />
      </button>
    </motion.div>
  );
}
export function Toaster() {
  const items = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => records,
  );
  useEffect(() => {
    function undo(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const target = e.target as HTMLElement;
        if (target.closest('input,textarea,[contenteditable=true]')) return;
        const item = [...records].reverse().find((record) => record.action?.label === 'Undo');
        if (item) {
          e.preventDefault();
          try {
            item.action?.onAction();
          } finally {
            dismiss(item.id);
          }
        }
      }
    }
    window.addEventListener('keydown', undo);
    return () => window.removeEventListener('keydown', undo);
  }, []);
  return (
    <div
      aria-label="Notifications"
      className="pointer-events-none fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2"
    >
      {items.map((item) => (
        <ToastItem key={item.id} item={item} />
      ))}
    </div>
  );
}
