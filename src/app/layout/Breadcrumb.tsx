import { Fragment } from 'react';
export function Breadcrumb({ items }: { items: { label: string; href?: string; onClick?: () => void }[] }) {
  const visible = items.length > 3 ? [items[0], ...items.slice(-2)] : items;
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center text-body-lg text-fg-3">
        {visible.map((item, index) => (
          <Fragment key={index}>
            {index > 0 && (
              <li aria-hidden="true" className="mx-2 text-fg-4">
                /
              </li>
            )}
            <li className="min-w-0 truncate">
              {index === visible.length - 1 ? (
                <span aria-current="page" className="text-body-lg font-semibold text-fg">
                  {item.label}
                </span>
              ) : item.href ? (
                <a href={item.href} className="hover:text-fg">
                  {item.label}
                </a>
              ) : (
                <button type="button" onClick={item.onClick} className="ds-control rounded-xs hover:text-fg">
                  {item.label}
                </button>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
