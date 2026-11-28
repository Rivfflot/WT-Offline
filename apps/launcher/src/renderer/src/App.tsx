import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Settings } from '@shared/schemas/settings.ts';
import { LanguageMenu } from './components/LanguageMenu.tsx';
import { applyLanguage, resolveLanguage } from './i18n/index.ts';
import { ipcOn } from './ipc.ts';
import { WelcomePage } from './pages/WelcomePage.tsx';

interface AppProps {
  readonly initialSettings: Settings;
  readonly systemLocale: string;
}

export function App({ initialSettings, systemLocale }: AppProps) {
  const { t } = useTranslation();
  const [settings, setSettings] = useState(initialSettings);

  useEffect(() => ipcOn('event:settings-changed', setSettings), []);
  useEffect(() => applyLanguage(resolveLanguage(settings.language, systemLocale)), [settings.language, systemLocale]);

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-title">{t('app.title')}</h1>
        <LanguageMenu value={settings.language} />
      </header>
      <main className="app-main">
        <WelcomePage />
      </main>
    </div>
  );
}
