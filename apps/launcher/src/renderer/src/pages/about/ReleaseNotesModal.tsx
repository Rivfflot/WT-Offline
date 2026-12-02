import { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { MarkdownContent } from '../../components/MarkdownContent.tsx';

interface ReleaseNotesModalProps {
  readonly version: string;
  readonly notes: string;
  readonly onClose: () => void;
}

/** Standalone dialog displaying rendered Markdown release notes for an available launcher update. */
export function ReleaseNotesModal({ version, notes, onClose }: ReleaseNotesModalProps) {
  const { t } = useTranslation();
  const titleId = useId();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return createPortal(
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="modal-head">
          <h3 id={titleId} className="modal-title">{t('about.update.notesTitle', { version })}</h3>
          <button
            type="button"
            className="modal-close"
            aria-label={t('about.update.closeNotes')}
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <div className="modal-body">
          <MarkdownContent markdown={notes} />
        </div>
        <footer className="modal-foot">
          <button type="button" className="button" onClick={onClose}>
            {t('about.update.closeNotes')}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
