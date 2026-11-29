import { useTranslation } from 'react-i18next';
import type { Settings, SettingsPatch } from '@shared/schemas/settings.ts';
import { FolderField } from '../../components/FolderField.tsx';
import { Row } from '../../components/Row.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ipcInvoke } from '../../ipc.ts';

interface DeveloperSettingsProps {
  readonly settings: Settings;
  readonly onError: (error: unknown) => void;
}

export function DeveloperSettings({ settings, onError }: DeveloperSettingsProps) {
  const { t } = useTranslation();
  const update = (patch: SettingsPatch): void => { ipcInvoke('settings:update', patch).catch(onError); };

  return (
    <Sheet title={t('settings.sections.dev')}>
      <Row label={t('settings.developer.mode')} hint={t('settings.developer.modeHint')}>
        <label className="check check-inline">
          <input type="checkbox" checked={settings.developerMode} onChange={(event) => update({ developerMode: event.target.checked })} />
          {t('settings.developer.enabled')}
        </label>
      </Row>
      <Row label={t('settings.developer.stock')} hint={t('settings.developer.stockHint')}>
        <FolderField path={settings.labStockPath} dialogTitle={t('settings.developer.stock')} onChosen={(path) => update({ labStockPath: path })} onError={onError} />
        {settings.labStockPath && <button type="button" className="button" onClick={() => update({ labStockPath: null })}>{t('settings.developer.reset')}</button>}
      </Row>
      <Row label={t('settings.developer.data')} hint={t('settings.developer.dataHint')}>
        <FolderField path={settings.labDataPath} dialogTitle={t('settings.developer.data')} onChosen={(path) => update({ labDataPath: path })} onError={onError} />
        {settings.labDataPath && <button type="button" className="button" onClick={() => update({ labDataPath: null })}>{t('settings.developer.reset')}</button>}
      </Row>
    </Sheet>
  );
}
