import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Settings } from '@shared/schemas/settings.ts';
import { Row } from '../../components/Row.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ipcInvoke } from '../../ipc.ts';

interface DiagnosticsSettingsProps {
  readonly settings: Settings;
  readonly serverRunning: boolean;
  readonly onError: (error: unknown) => void;
}

export function DiagnosticsSettings({ settings, onError, serverRunning }: DiagnosticsSettingsProps) {
  const { t } = useTranslation();
  const [exporting, setExporting] = useState(false);
  const [savedPath, setSavedPath] = useState<string | null>(null);

  const updateLogging = (loggingEnabled: boolean): void => {
    ipcInvoke('settings:update', { loggingEnabled }).catch(onError);
  };

  async function save(): Promise<void> {
    setExporting(true);
    setSavedPath(null);
    try {
      const result = await ipcInvoke('app:exportDiagnostics');
      setSavedPath(result.path);
    } catch (error) {
      onError(error);
    } finally {
      setExporting(false);
    }
  }

  return (
    <Sheet title={t('settings.sections.diag')}>
      <Row label={t('settings.diagnostics.recordLogs')} hint={t('settings.diagnostics.recordLogsHint')}>
        <label className="check check-inline">
          <input
            type="checkbox"
            checked={settings.loggingEnabled}
            onChange={(event) => updateLogging(event.target.checked)}
          />
          {t('settings.diagnostics.recordLogsToggle')}
        </label>
      </Row>
      <Row label={t('settings.diagnostics.logs')} hint={t('settings.diagnostics.logsHint')}>
        <button type="button" className="button" onClick={() => ipcInvoke('app:openLogsFolder').catch(onError)}>
          {t('settings.diagnostics.openLogs')}
        </button>
      </Row>
      <Row label={t('settings.diagnostics.export')} hint={t('settings.diagnostics.exportHint')}>
        <button type="button" className="button" disabled={exporting} onClick={() => { void save(); }}>
          {t('settings.diagnostics.save')}
        </button>
      </Row>
      <Row label={t('settings.diagnostics.serverStatus')}>
        <button type="button" className="button" disabled={!serverRunning} onClick={() => ipcInvoke('launch:openServerStatus').catch(onError)}>
          {t('settings.diagnostics.openStatus')}
        </button>
      </Row>
      {!settings.loggingEnabled && <p className="small">{t('settings.diagnostics.loggingDisabledNotice')}</p>}
      {savedPath && <p className="small" role="status">{t('settings.diagnostics.saved', { path: savedPath })}</p>}
    </Sheet>
  );
}
