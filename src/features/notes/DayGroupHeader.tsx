export function DayGroupHeader({ label, count }: { label: string; count: number }) {
  return (
    <h2 className="sticky top-0 z-10 flex h-9 items-center justify-between bg-surface/92 px-4 font-mono text-mono-label text-fg-3 backdrop-blur-sm">
      <span>{label}</span>
      <span className="text-fg-4">{count}</span>
    </h2>
  );
}
