import { useTranslation } from 'react-i18next';
import type { Settings } from '@shared/schemas/settings.ts';
import { Row } from '../../components/Row.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { LanguageMenu } from '../../shell/LanguageMenu.tsx';

/** General launcher settings. */
export function GeneralSettings({ settings, onError }: { readonly settings: Settings; readonly onError: (error: unknown) => void }) {
  const { t } = useTranslation();
  return (
    <Sheet title={t('settings.sections.general')}>
      <Row label={t('settings.language')} hint={t('settings.languageHint')}>
        <LanguageMenu value={settings.language} onError={onError} plain />
      </Row>
    </Sheet>
  );
}
