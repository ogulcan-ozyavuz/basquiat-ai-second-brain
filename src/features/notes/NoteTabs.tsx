import type { ReactNode } from 'react';
import { Badge, TabCard } from '../../design';
export function NoteTabs({
  value,
  onValueChange,
  count,
  tools,
  children,
}: {
  value: string;
  onValueChange: (value: string) => void;
  count: number;
  tools: ReactNode;
  children: ReactNode;
}) {
  return (
    <TabCard
      label="Note sections"
      value={value}
      onValueChange={onValueChange}
      tools={tools}
      items={[
        { value: 'note', label: 'Note' },
        { value: 'summary', label: 'Summary' },
        {
          value: 'tasks',
          label: <span className="flex items-center gap-1.5">Tasks {count > 0 && <Badge>{count}</Badge>}</span>,
        },
      ]}
    >
      <div className="pt-2">{children}</div>
    </TabCard>
  );
}
