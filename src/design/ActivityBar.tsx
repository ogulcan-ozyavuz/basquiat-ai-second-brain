import { identityVar } from './identity';
export function ActivityBar({ label = 'AI is working' }: { label?: string }) {
  return (
    <div role="status" aria-label={label} className="ds-activity h-0.5 overflow-hidden rounded-pill">
      <div className="flex h-full w-[200%] gap-0.5">
        {(
          [
            'violet',
            'emerald',
            'tangerine',
            'fuchsia',
            'azure',
            'violet',
            'emerald',
            'tangerine',
            'fuchsia',
            'azure',
          ] as const
        ).map((color, i) => (
          <span key={i} className="h-full flex-1 rounded-pill" style={{ background: identityVar(color) }} />
        ))}
      </div>
    </div>
  );
}
