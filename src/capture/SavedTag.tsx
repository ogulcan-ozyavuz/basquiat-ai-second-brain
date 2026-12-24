import { Check } from 'lucide-react';
export function SavedTag({ label }: { label: string }) {
  return (
    <div className="capture-saved" role="status">
      <span className="inline-flex items-center gap-2 rounded-pill bg-tag-glass px-4 py-2 text-caption text-white shadow-e2 backdrop-blur-lg">
        <Check size={16} strokeWidth={1.75} />
        {label}
      </span>
    </div>
  );
}
