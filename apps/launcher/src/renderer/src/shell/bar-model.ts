import type { ReactNode } from 'react';

/**
 * What the bottom bar shows: the state of the current task, its progress, and the primary action
 * (the large red button), which is always the most important next step.
 */

export type StatusTone = 'ok' | 'warn' | 'bad' | 'idle' | 'busy';

export interface BarAction {
  readonly label: string;
  readonly disabled?: boolean;
  readonly onClick?: () => void;
}

export interface BarProgress {
  readonly value: number;
  /** Null for work without a measurable end. */
  readonly max: number | null;
  readonly start?: string;
  readonly end?: string;
}

export interface BarModel {
  readonly tone: StatusTone;
  readonly title: string;
  readonly detail?: ReactNode;
  readonly progress?: BarProgress;
  readonly primary: BarAction;
  readonly secondary?: BarAction;
}
