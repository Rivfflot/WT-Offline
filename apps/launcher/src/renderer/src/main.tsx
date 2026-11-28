import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { initI18n, resolveLanguage } from './i18n/index.ts';
import { ipcInvoke } from './ipc.ts';
import './styles/app.css';

async function start(): Promise<void> {
  const [settings, info, install] = await Promise.all([ipcInvoke('settings:get'), ipcInvoke('app:getInfo'), ipcInvoke('install:getRecord')]);
  const language = resolveLanguage(settings.language, info.systemLocale);
  await initI18n(language);
  document.documentElement.lang = language;
  const root = document.getElementById('root');
  if (!root) throw new Error('#root is missing from index.html');
  createRoot(root).render(
    <StrictMode>
      <App initialSettings={settings} systemLocale={info.systemLocale} initialRecord={install.record} defaultDataPath={install.defaultDataPath} />
    </StrictMode>,
  );
}

void start();
