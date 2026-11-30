import { once } from 'node:events';
import { isAbsolute, join, relative } from 'node:path';
import { GAME_FILES, isInSteamLibrary } from '@wto/patcher';
import { AppError } from '@shared/errors.ts';
import { parseLaunchArguments } from '@shared/launch-arguments.ts';
import { ORDINARY_LAUNCH_ENABLED } from '@shared/schemas/launch.ts';
import type { InstallRecord } from '@shared/schemas/install.ts';
import type { Settings } from '@shared/schemas/settings.ts';
import { canonicalCopyPath, copyPathContains } from '../install/install-record.ts';
import { STOCK_BACKUP_FOLDER } from '../install/stock-backup.ts';
import { runGameProcess } from './game-process.ts';
import { startLocalServer } from './local-server.ts';

export async function ordinaryLaunchPaths(record: InstallRecord) {
  const paths = [record.copyPath, record.stockBackupPath, record.dataPath] as const;
  if (paths.some((path) => !isAbsolute(path))) throw new AppError('launch_location');
  const [copyPath, stockPath, dataPath] = await Promise.all([
    canonicalCopyPath(record.copyPath), canonicalCopyPath(record.stockBackupPath), canonicalCopyPath(record.dataPath),
  ]);
  const executable = await canonicalCopyPath(join(copyPath, GAME_FILES.executable));
  const source = record.sourcePath;
  if (relative(copyPath, stockPath).toLowerCase() !== STOCK_BACKUP_FOLDER.toLowerCase() ||
      relative(copyPath, executable).toLowerCase() !== GAME_FILES.executable.toLowerCase() ||
      copyPathContains(stockPath, dataPath) ||
      (source !== null && [copyPath, dataPath].some((path) => copyPathContains(source, path)))) {
    throw new AppError('launch_location');
  }
  if (isInSteamLibrary(copyPath) || isInSteamLibrary(dataPath)) throw new AppError('launch_copy_in_steam');
  return { copyPath: copyPath, stockPath: stockPath, dataPath: dataPath };
}

type OrdinaryPhase = 'starting-server' | 'starting-game' | 'running' | 'server-running';

export async function runOrdinaryLaunch(
  copyPath: string, dataPath: string, port: number, settings: Settings, signal: AbortSignal,
  publish: (phase: OrdinaryPhase) => void,
): Promise<void> {
  if (!ORDINARY_LAUNCH_ENABLED) throw new AppError('launch_disabled');
  const args = parseLaunchArguments(settings.launchArguments);
  if (!args) throw new AppError('launch_game_failed');
  publish('starting-server');
  const server = await startLocalServer({ gameFolder: copyPath, dataFolder: dataPath, port }, signal);
  const stop = new AbortController();
  const runSignal = AbortSignal.any([signal, stop.signal]);
  const serverExited = server.exited.then(() => { throw new AppError('launch_server_exited'); });
  publish('starting-game');
  const game = runGameProcess(copyPath, args, runSignal, () => publish('running'));
  try {
    await Promise.race([game, serverExited]);
    runSignal.throwIfAborted();
    if (!settings.closeServerOnGameExit) {
      publish('server-running');
      if (!runSignal.aborted) await Promise.race([once(runSignal, 'abort'), serverExited]);
    }
  } finally {
    stop.abort();
    await game.catch(() => undefined);
    await server.close();
  }
}
