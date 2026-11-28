interface ProgressBarProps {
  readonly value: number;
  /** Without a max the bar shows that work is going on. */
  readonly max: number | null;
  readonly large?: boolean;
}

/** A thin bar filled to `value` of `max`. */
export function ProgressBar({ value, max, large = false }: ProgressBarProps) {
  const fraction = max ? Math.min(1, value / max) : null;
  return (
    <div
      className={large ? 'progress progress-large' : 'progress'}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={fraction === null ? undefined : Math.round(fraction * 100)}
    >
      <div className={fraction === null ? 'progress-fill progress-busy' : 'progress-fill'} style={fraction === null ? undefined : { width: `${fraction * 100}%` }} />
    </div>
  );
}
