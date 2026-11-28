import type { ReactNode } from 'react';

interface SheetProps {
  readonly title: string;
  /** Short context at the right of the heading. */
  readonly aside?: ReactNode;
  /** Actions and notes under the content. */
  readonly foot?: ReactNode;
  readonly children: ReactNode;
}

/** A page's content panel over the dimmed background art. */
export function Sheet({ title, aside, foot, children }: SheetProps) {
  return (
    <section className="sheet">
      <header className="sheet-head">
        <h2>{title}</h2>
        {aside !== undefined && <span className="sheet-aside">{aside}</span>}
      </header>
      <div className="sheet-body">{children}</div>
      {foot !== undefined && <footer className="sheet-foot">{foot}</footer>}
    </section>
  );
}
