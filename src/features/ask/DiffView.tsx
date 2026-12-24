export function DiffView({ before, after }: { before: string; after: string }) {
  const oldLines = before.split('\n'),
    newLines = after.split('\n');
  let prefix = 0,
    suffix = 0;
  while (prefix < Math.min(oldLines.length, newLines.length) && oldLines[prefix] === newLines[prefix]) prefix++;
  while (
    suffix < Math.min(oldLines.length, newLines.length) - prefix &&
    oldLines[oldLines.length - suffix - 1] === newLines[newLines.length - suffix - 1]
  )
    suffix++;
  const rows = [
    ...oldLines.slice(0, prefix).map((text) => ({ text, kind: 'same' })),
    ...oldLines.slice(prefix, oldLines.length - suffix).map((text) => ({ text, kind: 'removed' })),
    ...newLines.slice(prefix, newLines.length - suffix).map((text) => ({ text, kind: 'added' })),
    ...newLines.slice(newLines.length - suffix).map((text) => ({ text, kind: 'same' })),
  ];
  return (
    <div aria-label="Proposed changes" className="overflow-hidden rounded-md border border-line text-body">
      {rows.map((row, index) => (
        <div
          key={index}
          className={`flex gap-3 px-3 py-1 ${row.kind === 'removed' ? 'bg-danger/10 text-danger-fg line-through' : row.kind === 'added' ? 'bg-id-emerald/12 text-status-done-fg' : 'text-fg-2'}`}
        >
          <span aria-hidden className="font-mono text-fg-3">
            {row.kind === 'removed' ? '−' : row.kind === 'added' ? '+' : ' '}
          </span>
          <span className="min-w-0 whitespace-pre-wrap break-words">{row.text || '\u00a0'}</span>
        </div>
      ))}
    </div>
  );
}
