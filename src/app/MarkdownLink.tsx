import type { AnchorHTMLAttributes } from 'react';
import { toast } from '../design';
import { getPlatform } from '../platform';

const EXTERNAL = /^(https?:|mailto:)/i;

/**
 * react-markdown `a` for notes, AI answers, briefs and task updates: a link opens in the default browser,
 * never inside the app's window (Rust's navigation guard also blocks that). Other schemes do nothing.
 */
export function MarkdownLink({
  href,
  children,
  node: _node,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { node?: unknown }) {
  return (
    <a
      {...rest}
      href={href}
      rel="noreferrer"
      onClick={(event) => {
        event.preventDefault();
        if (!href || !EXTERNAL.test(href)) return;
        void getPlatform()
          .openExternal(href)
          .catch(() => toast({ message: 'Could not open the link', tone: 'warning' }));
      }}
    >
      {children}
    </a>
  );
}

export const markdownComponents = { a: MarkdownLink };
