import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Notice } from '../../components/Notice.tsx';
import { ProgressBar } from '../../components/ProgressBar.tsx';
import { formatBytes } from '../../format.ts';
import type { AppUpdateState } from '../../shell/useAppUpdate.ts';
import { ReleaseNotesModal } from './ReleaseNotesModal.tsx';

export function AppUpdateSection({ state }: { readonly state: AppUpdateState }) {
  const { t } = useTranslation();
  const [notesOpen, setNotesOpen] = useState(false);
  if (!state.supported) return null;
  const { check, busy, progress } = state;
  const available = check?.status === 'available' && busy !== 'checking' ? check : null;
  const notes = available?.release.notes.trim() ?? '';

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
      {available && (
        <Notice tone="info">
          <p>{t('about.update.available', { version: available.release.version, size: formatBytes(available.release.size) })}</p>
          {busy === 'downloading' && (
            <>
              <p>{t('about.update.downloading')}</p>
              <ProgressBar value={progress?.received ?? 0} max={progress?.total ?? null} />
            </>
          )}
          {(busy !== 'downloading' || notes) && (
            <div className="update-actions">
              {busy !== 'downloading' && (
                <button
                  type="button"
                  className="button button-primary"
                  disabled={busy !== null}
                  onClick={() => {
                    if (available.ready) state.install(available.release.version);
                    else state.download(available.release.version);
                  }}
                >
                  {t(busy === 'installing' ? 'about.update.installing' : available.ready ? 'about.update.install' : 'about.update.download')}
                </button>
              )}
              {notes && (
                <button type="button" className="button button-compact" onClick={() => setNotesOpen(true)}>
                  {t('about.update.viewNotes')}
                </button>
              )}
            </div>
          )}
        </Notice>
      )}
      {notesOpen && available && notes && (
        <ReleaseNotesModal
          version={available.release.version}
          notes={notes}
          onClose={() => setNotesOpen(false)}
        />
      )}
    </section>
  );
}
