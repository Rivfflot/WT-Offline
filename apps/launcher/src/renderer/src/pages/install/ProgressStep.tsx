import { useTranslation } from 'react-i18next';
import type { InstallProgress } from '@shared/schemas/install.ts';
import { ProgressBar } from '../../components/ProgressBar.tsx';
import { formatBytes } from '../../format.ts';

interface ProgressStepProps {
  readonly progress: InstallProgress | null;
  readonly cancelling: boolean;
  readonly onCancel: () => void;
}

/** Step 5: the installation running. Only the copy can be stopped; the other phases take seconds. */
export function ProgressStep({ progress, cancelling, onCancel }: ProgressStepProps) {
  const { t } = useTranslation();
  const phase = progress?.phase ?? 'checking';
  const copying = phase === 'copying' && progress !== null;
  return (
    <section className="step">
      <h2>{t('progress.title')}</h2>
      <p>{t(`progress.phase.${phase}`)}</p>
      <ProgressBar value={copying ? progress.doneBytes : 0} max={copying ? progress.totalBytes : null} />
      {copying && (
        <p className="muted">
          {t('progress.copied', {
            done: formatBytes(progress.doneBytes),
            total: formatBytes(progress.totalBytes),
            doneFiles: progress.doneFiles,
            totalFiles: progress.totalFiles,
          })}
        </p>
      )}
      {copying && (
        <button type="button" className="button" onClick={onCancel} disabled={cancelling}>
          {cancelling ? t('progress.cancelling') : t('progress.cancel')}
        </button>
      )}
    </section>
  );
}
