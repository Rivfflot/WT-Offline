import type { ReactNode } from 'react';

/** A boxed message: information, a warning the player can go past, or a problem that stops them. */
export function Notice({ tone, children }: { readonly tone: 'info' | 'warning' | 'error'; readonly children: ReactNode }) {
  return <div className={`notice notice-${tone}`}>{children}</div>;
}
