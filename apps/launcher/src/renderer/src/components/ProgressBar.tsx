/** A bar filled to `value` of `max`; without a max it shows that work is going on. */
export function ProgressBar({ value, max }: { readonly value: number; readonly max: number | null }) {
  const fraction = max ? Math.min(1, value / max) : null;
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={fraction === null ? undefined : Math.round(fraction * 100)}>
      <div className={fraction === null ? 'progress-fill progress-busy' : 'progress-fill'} style={fraction === null ? undefined : { width: `${fraction * 100}%` }} />
    </div>
  );
}
