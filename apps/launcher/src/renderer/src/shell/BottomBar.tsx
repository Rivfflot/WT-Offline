import { ProgressBar } from '../components/ProgressBar.tsx';
import type { BarModel, StatusTone } from './bar-model.ts';

const TONE_MARKS: Record<StatusTone, string> = { ok: '✓', warn: '!', bad: '✕', idle: '·', busy: '' };

/** Status, progress and the primary action, at the bottom of every page. */
export function BottomBar({ model }: { readonly model: BarModel }) {
  const { tone, title, detail, progress, primary, secondary } = model;
  return (
    <section className="bottom-bar">
      <div className="status" role="status">
        <span className={`status-icon status-icon-${tone}`} aria-hidden="true">{TONE_MARKS[tone]}</span>
        <div className="status-text">
          <div className="status-title" data-ellipsis-tip={title}>{title}</div>
          {detail !== undefined && (
            <div className="status-detail" data-ellipsis-tip={typeof detail === 'string' ? detail : undefined}>{detail}</div>
          )}
        </div>
      </div>
      {secondary && (
        <button type="button" className="secondary-action" onClick={secondary.onClick} disabled={secondary.disabled}>
          {secondary.label}
        </button>
      )}
      {progress && (
        <div className="bar-progress">
          <ProgressBar value={progress.value} max={progress.max} />
          <div className="bar-progress-label">
            <span>{progress.start}</span>
            <span>{progress.end}</span>
          </div>
        </div>
      )}
      <button type="button" className="primary-action" onClick={primary.onClick} disabled={primary.disabled}>
        {primary.label}
      </button>
    </section>
  );
}
