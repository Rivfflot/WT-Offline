import { app, BrowserWindow, dialog } from 'electron';
import { AppError } from '@shared/errors.ts';
import { getSettings, updateSettings } from '../services/config/settings-store.ts';
import { measureFolder } from '../services/game-folder/folder-size.ts';
import { inspectGameFolder, requireFolder } from '../services/game-folder/inspect-game-folder.ts';
import { inspectTargetFolder } from '../services/game-folder/inspect-target-folder.ts';
import { cancelInstall, checkGameFolder, installGame } from '../services/install/install-game.ts';
import { defaultDataPath, readInstallRecord } from '../services/install/install-record.ts';
import { broadcast, handle } from './register.ts';

/** Registers the handler of every contract channel. One line per channel; the work is in services/. */
export function registerIpcHandlers(): void {
  handle('app:getInfo', () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    systemLocale: app.getLocale(),
    userDataPath: app.getPath('userData'),
  }));

  handle('dialog:pickFolder', async ({ title }, sender) => {
    const window = BrowserWindow.fromWebContents(sender);
    const options = { properties: ['openDirectory', 'createDirectory'] as Array<'openDirectory' | 'createDirectory'>, ...(title ? { title } : {}) };
    const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options);
    return { path: result.canceled ? null : (result.filePaths[0] ?? null) };
  });

  handle('install:inspectGameFolder', ({ path }) => inspectGameFolder(path));
  handle('install:inspectTargetFolder', ({ path, stockPath }) => inspectTargetFolder(path, stockPath));
  handle('install:measureFolder', async ({ path }) => {
    await requireFolder(path);
    try {
      return await measureFolder(path);
    } catch (error) {
      console.warn('[install] measuring the folder failed:', error);
      throw new AppError('folder_unreadable', { path });
    }
  });

  handle('install:checkPatches', ({ gamePath, dataPath }) => checkGameFolder(gamePath, dataPath));
  handle('install:start', (request) => installGame(request, (progress) => broadcast('event:install-progress', progress)));
  handle('install:cancel', () => ({ cancelled: cancelInstall() }));
  handle('install:getRecord', async () => ({ record: await readInstallRecord(), defaultDataPath: defaultDataPath() }));

  handle('settings:get', () => getSettings());
  handle('settings:update', async (patch) => {
    const settings = await updateSettings(patch);
    broadcast('event:settings-changed', settings);
    return settings;
  });
}
