import { Fragment, type ReactNode } from 'react';
import { Divider } from './Divider';
export function MetaRow({ items }: { items: { icon: ReactNode; label: ReactNode }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-y-2 text-small text-fg-3">
      {items.map((item, index) => (
        <Fragment key={index}>
          {index > 0 && <Divider vertical />}
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex size-6 items-center justify-center rounded-xs bg-subtle text-fg-2">
              {item.icon}
            </span>
            {item.label}
          </span>
        </Fragment>
      ))}
    </div>
  );
}
