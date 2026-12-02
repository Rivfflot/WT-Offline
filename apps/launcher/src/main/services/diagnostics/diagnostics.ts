import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { release } from 'node:os';
import { dirname, join } from 'node:path';
import { app, dialog, shell, type BrowserWindow } from 'electron';
import { zipSync } from 'fflate';
import { GAME_FILES } from '@wto/patcher';
import { AppError } from '@shared/errors.ts';
import type { InstallRecord } from '@shared/schemas/install.ts';
import { PORTABLE_UPDATE_LOG_FILENAME } from '../app-update/portable-update.ts';
import { getSettings } from '../config/settings-store.ts';
import { COPIES_FILENAME, readInstallRecord } from '../install/install-record.ts';
import { LAUNCHER_LOG_FILES, launcherLogFolder } from './launcher-log.ts';

type ArchiveFiles = Record<string, Uint8Array>;

/** Bound individual client log files so a huge crash dump or session log cannot exhaust memory. */
const MAX_CLIENT_LOG_BYTES = 16 * 1024 * 1024;
/** Number of recent .game_logs entries listed in client-logs/summary.json. */
const RECENT_GAME_LOGS_LIMIT = 10;
const HOOK_LOG_FILENAME = 'wto_ws.log';
const HOOK_CONFIG_FILENAME = 'wto_ws.cfg';

interface ListedFile {
  readonly name: string;
  readonly size: number;
  readonly modifiedAt: string;
}

export async function openLogsFolder(): Promise<void> {
  const path = launcherLogFolder();
  try {
    await mkdir(path, { recursive: true });
    const failure = await shell.openPath(path);
    if (failure) throw new Error(failure);
  } catch (error) {
    console.warn('[diagnostics] opening the log folder failed:', error);
    throw new AppError('logs_folder_open_failed');
  }
}

export async function exportDiagnostics(window: BrowserWindow | null): Promise<{ path: string | null }> {
  try {
    const date = new Date().toISOString().slice(0, 10);
    const options = {
      defaultPath: `WTOffline-diagnostics-${date}.zip`,
      filters: [{ name: 'ZIP', extensions: ['zip'] }],
    };
    const result = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options);
    if (result.canceled || !result.filePath) return { path: null };

    const files: ArchiveFiles = {};
    const userData = app.getPath('userData');
    await addFile(files, 'settings.json', join(userData, 'settings.json'));
    await addFile(files, COPIES_FILENAME, join(userData, COPIES_FILENAME));
    const launcherLogs = launcherLogFolder();
    if ((await ifPresent(() => lstat(launcherLogs)))?.isDirectory()) {
      for (const name of LAUNCHER_LOG_FILES) {
        await addFile(files, `launcher-logs/${name}`, join(launcherLogs, name));
      }
    }
    await addFile(
      files,
      `launcher-logs/${PORTABLE_UPDATE_LOG_FILENAME}`,
      join(userData, 'launcher-updates', PORTABLE_UPDATE_LOG_FILENAME),
    );
    const [record, settings] = await Promise.all([readInstallRecord(), getSettings()]);
    const dataPath = (settings.developerMode ? settings.labDataPath : null) ?? record?.dataPath;
    if (dataPath) await addServerLogs(files, dataPath);
    if (record) await addClientLogs(files, record, settings.loggingEnabled);

    const temporary = `${result.filePath}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, zipSync(files), { flag: 'wx' });
      await rename(temporary, result.filePath);
    } catch (error) {
      await rm(temporary, { force: true }).catch(() => undefined);
      throw error;
    }
    return { path: result.filePath };
  } catch (error) {
    console.error('[diagnostics] exporting the archive failed:', error);
    throw new AppError('diagnostics_export_failed');
  }
}

/** Include the server's request journals. Traffic bodies can contain player data. */
async function addServerLogs(files: ArchiveFiles, dataPath: string): Promise<void> {
  const root = join(dataPath, 'logs');
  if (!(await ifPresent(() => lstat(root)))?.isDirectory()) return;
  const sessions = await ifPresent(() => readdir(root, { withFileTypes: true }));
  for (const session of sessions ?? []) {
    if (!session.isDirectory() || !/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(session.name)) continue;
    const source = join(root, session.name, 'requests.jsonl');
    await addFile(files, `server-logs/${session.name}/requests.jsonl`, source);
  }
}

/**
 * Include the hook library log, the latest game .clog and embedded browser log, and a small
 * metadata summary for the active client so crashes and web-UI issues can be diagnosed without
 * touching player saves.
 */
async function addClientLogs(files: ArchiveFiles, record: InstallRecord, loggingEnabled: boolean): Promise<void> {
  const exeFolder = join(record.copyPath, dirname(GAME_FILES.executable));
  const hookLogPath = join(exeFolder, HOOK_LOG_FILENAME);
  const hookConfigPath = join(exeFolder, HOOK_CONFIG_FILENAME);
  const gameLogsFolder = join(record.copyPath, '.game_logs');

  const [hookLogStat, hookConfigStat] = await Promise.all([
    readRegularFileStat(hookLogPath),
    readRegularFileStat(hookConfigPath),
  ]);

  let hookLogIncluded = false;
  let hookLogOmittedReason: string | null = null;
  if (hookLogStat) {
    const added = await addBoundedClientFile(files, `client-logs/${HOOK_LOG_FILENAME}`, hookLogPath, hookLogStat.size);
    hookLogIncluded = added.included;
    hookLogOmittedReason = added.omittedReason;
  }

  const recentGameLogs: ListedFile[] = [];
  let latestClog: ListedFile | null = null;
  let latestClogIncluded = false;
  let latestClogOmittedReason: string | null = null;
  let latestBrowserLog: ListedFile | null = null;
  let latestBrowserLogIncluded = false;
  let latestBrowserLogOmittedReason: string | null = null;

  const gameLogsDirStat = await safeStat(gameLogsFolder);
  if (gameLogsDirStat?.isDirectory()) {
    const entries = await safeReadDir(gameLogsFolder);
    const inspected: Array<ListedFile & { readonly mtimeMs: number }> = [];
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const stats = await readRegularFileStat(join(gameLogsFolder, entry.name));
      if (!stats) continue;
      inspected.push({
        name: entry.name,
        size: stats.size,
        modifiedAt: new Date(stats.mtimeMs).toISOString(),
        mtimeMs: stats.mtimeMs,
      });
    }
    inspected.sort((left, right) => right.mtimeMs - left.mtimeMs);
    for (const item of inspected.slice(0, RECENT_GAME_LOGS_LIMIT)) {
      recentGameLogs.push({ name: item.name, size: item.size, modifiedAt: item.modifiedAt });
    }
    const newestClog = inspected.find((item) => item.name.toLowerCase().endsWith('.clog')) ?? null;
    if (newestClog) {
      latestClog = { name: newestClog.name, size: newestClog.size, modifiedAt: newestClog.modifiedAt };
      const added = await addBoundedClientFile(
        files,
        `client-logs/game-logs/${newestClog.name}`,
        join(gameLogsFolder, newestClog.name),
        newestClog.size,
      );
      latestClogIncluded = added.included;
      latestClogOmittedReason = added.omittedReason;
    }
    const newestBrowserLog = inspected.find((item) => item.name.toLowerCase().endsWith('-browser.log')) ?? null;
    if (newestBrowserLog) {
      latestBrowserLog = {
        name: newestBrowserLog.name,
        size: newestBrowserLog.size,
        modifiedAt: newestBrowserLog.modifiedAt,
      };
      const added = await addBoundedClientFile(
        files,
        `client-logs/game-logs/${newestBrowserLog.name}`,
        join(gameLogsFolder, newestBrowserLog.name),
        newestBrowserLog.size,
      );
      latestBrowserLogIncluded = added.included;
      latestBrowserLogOmittedReason = added.omittedReason;
    }
  }

  const summary = {
    exportedAt: new Date().toISOString(),
    launcherVersion: app.getVersion(),
    loggingEnabled,
    platform: process.platform,
    arch: process.arch,
    osRelease: release(),
    copyId: record.id,
    gameVersion: record.gameVersion,
    hookConfig: hookConfigStat
      ? { present: true, size: hookConfigStat.size, modifiedAt: new Date(hookConfigStat.mtimeMs).toISOString() }
      : { present: false },
    hookLog: hookLogStat
      ? {
          present: true,
          size: hookLogStat.size,
          modifiedAt: new Date(hookLogStat.mtimeMs).toISOString(),
          included: hookLogIncluded,
          ...(hookLogOmittedReason ? { omittedReason: hookLogOmittedReason } : {}),
        }
      : { present: false },
    gameLogsFolderPresent: gameLogsDirStat?.isDirectory() ?? false,
    recentGameLogs,
    latestClog: latestClog
      ? {
          ...latestClog,
          included: latestClogIncluded,
          ...(latestClogOmittedReason ? { omittedReason: latestClogOmittedReason } : {}),
        }
      : null,
    latestBrowserLog: latestBrowserLog
      ? {
          ...latestBrowserLog,
          included: latestBrowserLogIncluded,
          ...(latestBrowserLogOmittedReason ? { omittedReason: latestBrowserLogOmittedReason } : {}),
        }
      : null,
  };
  files['client-logs/summary.json'] = new TextEncoder().encode(`${JSON.stringify(summary, null, 2)}\n`);
}

async function addBoundedClientFile(
  files: ArchiveFiles,
  entry: string,
  path: string,
  size: number,
): Promise<{ readonly included: boolean; readonly omittedReason: string | null }> {
  if (size > MAX_CLIENT_LOG_BYTES) return { included: false, omittedReason: 'too-large' };
  try {
    const bytes = await readFile(path);
    if (bytes.byteLength > MAX_CLIENT_LOG_BYTES) return { included: false, omittedReason: 'too-large' };
    files[entry] = bytes;
    return { included: true, omittedReason: null };
  } catch (error) {
    console.warn('[diagnostics] could not read client log:', path, error);
    return { included: false, omittedReason: 'unreadable' };
  }
}

async function readRegularFileStat(path: string) {
  const stats = await safeStat(path);
  return stats?.isFile() ? stats : null;
}

async function safeStat(path: string) {
  try {
    return await lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.warn('[diagnostics] could not inspect path:', path, error);
    }
    return null;
  }
}

async function safeReadDir(path: string) {
  try {
    return await readdir(path, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.warn('[diagnostics] could not read folder:', path, error);
    }
    return [];
  }
}

async function addFile(files: ArchiveFiles, entry: string, path: string): Promise<void> {
  if (!(await ifPresent(() => lstat(path)))?.isFile()) return;
  const bytes = await ifPresent(() => readFile(path));
  if (bytes) files[entry] = bytes;
}

async function ifPresent<T>(operation: () => Promise<T>): Promise<T | undefined> {
  try {
    return await operation();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}
