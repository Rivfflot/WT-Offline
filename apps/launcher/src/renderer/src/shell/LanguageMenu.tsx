import { useTranslation } from 'react-i18next';
import { LANGUAGE_CHOICES, type LanguageChoice } from '@shared/languages.ts';
import { ipcInvoke } from '../ipc.ts';

interface LanguageMenuProps {
  readonly value: LanguageChoice;
  readonly onError: (error: unknown) => void;
  /** Plain select for a settings row; the title bar draws it with a globe. */
  readonly plain?: boolean;
}

/** The launcher's display language; the change comes back as event:settings-changed. */
export function LanguageMenu({ value, onError, plain = false }: LanguageMenuProps) {
  const { t } = useTranslation();
  const select = (
    <select
      className={plain ? 'select' : undefined}
      value={value}
      aria-label={t('language.label')}
      onChange={(event) => {
        ipcInvoke('settings:update', { language: event.target.value as LanguageChoice }).catch(onError);
      }}
    >
      {LANGUAGE_CHOICES.map((choice) => (
        <option key={choice} value={choice}>{t(`language.${choice}`)}</option>
      ))}
    </select>
  );
  if (plain) return select;
  return (
    <label className="language-menu" title={t('language.label')}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
      </svg>
      {select}
    </label>
  );
}
