import { Avatar, type AvatarProps } from './Avatar';
export function AvatarStack({
  people,
  size = 20,
  max = 3,
}: {
  people: AvatarProps[];
  size?: AvatarProps['size'];
  max?: number;
}) {
  return (
    <div className="flex items-center -space-x-1.5" aria-label={people.map((p) => p.name).join(', ')}>
      {people.slice(0, max).map((person, i) => (
        <Avatar {...person} key={i} size={size} className="ring-2 ring-surface" />
      ))}
      {people.length > max && (
        <span className="inline-flex size-6 items-center justify-center rounded-pill bg-subtle text-caption text-fg-3 ring-2 ring-surface">
          +{people.length - max}
        </span>
      )}
    </div>
  );
}
