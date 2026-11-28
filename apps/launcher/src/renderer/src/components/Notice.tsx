import type { ReactNode } from 'react';

type Tone = 'info' | 'warning' | 'error';

const ICONS: Record<Tone, string> = { info: '✓', warning: '⚠', error: '✕' };

/** A boxed message: a result, a warning the player can go past, or a problem that stops them. */
export function Notice({ tone, children }: { readonly tone: Tone; readonly children: ReactNode }) {
  return (
    <div className={`notice notice-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <span className="notice-icon" aria-hidden="true">{ICONS[tone]}</span>
      <div className="notice-body">{children}</div>
    </div>
  );
}
