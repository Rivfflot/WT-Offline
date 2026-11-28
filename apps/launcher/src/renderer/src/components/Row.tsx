import type { ReactNode } from 'react';

interface RowProps {
  readonly label: ReactNode;
  readonly hint?: ReactNode;
  readonly children: ReactNode;
}

/** A label with an optional hint on the left, its value or controls on the right. */
export function Row({ label, hint, children }: RowProps) {
  return (
    <div className="row">
      <div className="row-label">
        {label}
        {hint !== undefined && <small>{hint}</small>}
      </div>
      <div className="row-control">{children}</div>
    </div>
  );
}
