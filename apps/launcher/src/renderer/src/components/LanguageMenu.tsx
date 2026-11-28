import { useTranslation } from 'react-i18next';
import { LANGUAGE_CHOICES, type LanguageChoice } from '@shared/languages.ts';
import { ipcInvoke } from '../ipc.ts';
import { useErrorMessage } from '../useErrorMessage.ts';

export function LanguageMenu({ value }: { readonly value: LanguageChoice }) {
  const { t } = useTranslation();
  const { message, report } = useErrorMessage();

  return (
    <label className="language-menu">
      <span>{t('language.label')}</span>
      <select
        value={value}
        onChange={(event) => {
          const language = event.target.value as LanguageChoice;
          ipcInvoke('settings:update', { language }).catch(report);
        }}
      >
        {LANGUAGE_CHOICES.map((choice) => (
          <option key={choice} value={choice}>
            {t(`language.${choice}`)}
          </option>
        ))}
      </select>
      {message && <span className="error-text">{message}</span>}
    </label>
  );
}
