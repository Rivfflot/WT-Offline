import { app } from 'electron';
import { getSettings, updateSettings } from '../services/config/settings-store.ts';
import { broadcast, handle } from './register.ts';

/** Registers the handler of every contract channel. One line per channel; the work is in services/. */
export function registerIpcHandlers(): void {
  handle('app:getInfo', () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    systemLocale: app.getLocale(),
    userDataPath: app.getPath('userData'),
  }));

  handle('settings:get', () => getSettings());
  handle('settings:update', async (patch) => {
    const settings = await updateSettings(patch);
    broadcast('event:settings-changed', settings);
    return settings;
  });
}
