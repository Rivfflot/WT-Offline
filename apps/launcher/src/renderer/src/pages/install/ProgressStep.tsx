import { useTranslation } from 'react-i18next';
import { INSTALL_PHASES, type InstallProgress } from '@shared/schemas/install.ts';
import { ProgressBar } from '../../components/ProgressBar.tsx';
import { formatBytes } from '../../format.ts';

/**
 * Step 5: the installation running, phase by phase. Cancelling is in the bottom bar; only the
 * copy can be stopped, the other phases take seconds.
 */
export function ProgressStep({ progress }: { readonly progress: InstallProgress | null }) {
  const { t } = useTranslation();
  const phase = progress?.phase ?? 'checking';
  const current = INSTALL_PHASES.indexOf(phase);
  const copying = phase === 'copying' && progress !== null;
  return (
    <>
      {INSTALL_PHASES.map((name, position) => {
        const state = position < current ? 'done' : position === current ? 'current' : 'pending';
        return (
          <div key={name} className={`phase phase-${state}`}>
            <span className="phase-mark" aria-hidden="true">{state === 'done' ? '✓' : state === 'current' ? '›' : '·'}</span>
            {t(`progress.phase.${name}`)}
          </div>
        );
      })}
      <ProgressBar value={copying ? progress.doneBytes : 0} max={copying ? progress.totalBytes : null} large />
      {copying && (
        <div className="progress-caption">
          {t('progress.copied', {
            done: formatBytes(progress.doneBytes),
            total: formatBytes(progress.totalBytes),
            doneFiles: progress.doneFiles.toLocaleString(),
            totalFiles: progress.totalFiles.toLocaleString(),
          })}
        </div>
      )}
    </>
  );
}
