import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { InstallRecord } from '@shared/schemas/install.ts';
import type { Settings } from '@shared/schemas/settings.ts';
import { LanguageMenu } from './components/LanguageMenu.tsx';
import { applyLanguage, resolveLanguage } from './i18n/index.ts';
import { ipcOn } from './ipc.ts';
import { InstallWizard } from './pages/install/InstallWizard.tsx';
import { WelcomePage } from './pages/WelcomePage.tsx';

interface AppProps {
  readonly initialSettings: Settings;
  readonly systemLocale: string;
  readonly initialRecord: InstallRecord | null;
  readonly defaultDataPath: string;
}

export function App({ initialSettings, systemLocale, initialRecord, defaultDataPath }: AppProps) {
  const { t } = useTranslation();
  const [settings, setSettings] = useState(initialSettings);
  const [record, setRecord] = useState(initialRecord);
  const [installing, setInstalling] = useState(false);

  useEffect(() => ipcOn('event:settings-changed', setSettings), []);
  useEffect(() => applyLanguage(resolveLanguage(settings.language, systemLocale)), [settings.language, systemLocale]);

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-title">{t('app.title')}</h1>
        <LanguageMenu value={settings.language} />
      </header>
      <main className="app-main">
        {installing ? (
          <InstallWizard
            defaultDataPath={record?.dataPath ?? defaultDataPath}
            onInstalled={(installed) => { setRecord(installed); setInstalling(false); }}
            onClose={() => setInstalling(false)}
          />
        ) : (
          <WelcomePage record={record} onInstall={() => setInstalling(true)} />
        )}
      </main>
    </div>
  );
}
