export function Spinner({ size = 14, label = 'Loading' }: { size?: 14 | 16 | 20; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" role="status" aria-label={label} className="ds-spinner">
      <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.5" opacity=".25" />
      <path d="M10 2a8 8 0 0 1 8 8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
