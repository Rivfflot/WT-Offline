import { useTranslation } from 'react-i18next';
import type { LanguageChoice } from '@shared/languages.ts';
import { Wordmark } from '../components/Wordmark.tsx';
import { ipcInvoke } from '../ipc.ts';
import { LanguageMenu } from './LanguageMenu.tsx';
import { PAGES, type PageId } from './navigation.ts';

interface TitleBarProps {
  readonly page: PageId;
  /** False while a task such as the install wizard holds the window. */
  readonly navigationEnabled: boolean;
  readonly language: LanguageChoice;
  readonly onNavigate: (page: PageId) => void;
  readonly onError: (error: unknown) => void;
}

/** The window's own title bar: logo, page navigation, language, minimize and close. */
export function TitleBar({ page, navigationEnabled, language, onNavigate, onError }: TitleBarProps) {
  const { t } = useTranslation();
  return (
    <header className="titlebar">
      <div className="logo">
        <Wordmark className="logo-mark" />
        <div className="logo-sub">{t('app.subtitle')}</div>
      </div>
      <nav className="nav">
        {PAGES.map((id) => (
          <button
            key={id}
            type="button"
            className={navigationEnabled && id === page ? 'active' : undefined}
            disabled={!navigationEnabled}
            onClick={() => onNavigate(id)}
          >
            {t(`nav.${id}`)}
          </button>
        ))}
      </nav>
      <div className="titlebar-end">
        <LanguageMenu value={language} onError={onError} />
        <button type="button" className="window-button" title={t('window.minimize')} onClick={() => ipcInvoke('window:minimize').catch(onError)}>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1 6h10" stroke="currentColor" strokeWidth="1.4" /></svg>
        </button>
        <button type="button" className="window-button window-button-close" title={t('window.close')} onClick={() => ipcInvoke('window:close').catch(onError)}>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9" stroke="currentColor" strokeWidth="1.4" /></svg>
        </button>
      </div>
    </header>
  );
}
