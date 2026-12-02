import { useTranslation } from 'react-i18next';
import { Notice } from '../../components/Notice.tsx';
import { ProgressBar } from '../../components/ProgressBar.tsx';
import { formatBytes } from '../../format.ts';
import type { AppUpdateState } from '../../shell/useAppUpdate.ts';

export function AppUpdateSection({ state }: { readonly state: AppUpdateState }) {
  const { t } = useTranslation();
  if (!state.supported) return null;
  const { check, busy, progress } = state;
  return (
    <section className="about-card">
      <div className="about-card-head">
        <h3 className="about-card-title">{t('about.update.title')}</h3>
        <div className="about-card-actions">
          <button type="button" className="button" disabled={busy !== null} onClick={state.checkNow}>
            {t(busy === 'checking' ? 'about.update.checking' : 'about.pack.checkButton')}
          </button>
        </div>
      </div>
      <p className="about-card-meta">{t('about.update.check')}</p>
      {check?.status === 'current' && busy !== 'checking' && <Notice tone="info"><p>{t('about.update.current')}</p></Notice>}
      {check?.status === 'failed' && busy !== 'checking' && <Notice tone="error"><p>{t(`about.update.errors.${check.problem}`)}</p></Notice>}
      {check?.status === 'available' && busy !== 'checking' && (
        <Notice tone="info">
          <p>{t('about.update.available', { version: check.release.version, size: formatBytes(check.release.size) })}</p>
          {check.release.notes && <p className="small update-notes">{check.release.notes}</p>}
          {busy === 'downloading' ? (
            <>
              <p>{t('about.update.downloading')}</p>
              <ProgressBar value={progress?.received ?? 0} max={progress?.total ?? null} />
            </>
          ) : (
            <button
              type="button"
              className="button button-primary"
              disabled={busy !== null}
              onClick={() => {
                if (check.ready) state.install(check.release.version);
                else state.download(check.release.version);
              }}
            >
              {t(busy === 'installing' ? 'about.update.installing' : check.ready ? 'about.update.install' : 'about.update.download')}
            </button>
          )}
        </Notice>
      )}
    </section>
  );
}
