import type { BigIntStats } from 'node:fs';
import { copyFile, lstat, mkdir, readdir, rm } from 'node:fs/promises';
import { dirname, isAbsolute, join, normalize, parse, relative } from 'node:path';
import { app } from 'electron';
import { compareVersions, GAME_FILES, isInSteamLibrary } from '@wto/patcher';
import { AppError } from '@shared/errors.ts';
import type { Copies, GameFolderInspection, InstallRecord } from '@shared/schemas/install.ts';
import type { MaintenanceInfo, MaintenanceProgress, MaintenanceRequest } from '@shared/schemas/maintenance.ts';
import { inspectGameFolder } from '../game-folder/inspect-game-folder.ts';
import { sameVolume } from '../game-folder/inspect-target-folder.ts';
import { copyPlannedFiles, planCopy, type CopyPlan } from '../install/copy-game.ts';
import { fileHash, hardlinkResource, hasHardlinkEvidence, linkVerifiedResource, sameResource, verifyHardlinkResource } from '../install/hardlink-files.ts';
import { installationInProgress } from '../install/install-game.ts';
import { canonicalCopyPath, copyPathContains, listCopies, removeCopyRecord, updateCopyRecord } from '../install/install-record.ts';
import { checkPatches } from '../install/patch-check.ts';
import { STOCK_BACKUP_FOLDER } from '../install/stock-backup.ts';
import { gameProcessRunning, launchInProgress } from '../launch/launch-controller.ts';
import { labStatusUrl, readInstalledLab } from '../launch/lab-handoff.ts';
import { changeCopyFiles, fileInfo, stagedPath } from './change-copy-files.ts';

let current: { stop: AbortController; interruptible: boolean } | null = null;

export function maintenanceInProgress(): boolean {
  return current !== null;
}

export function cancelMaintenance(): void {
  if (current?.interruptible) current.stop.abort();
}

export async function maintenanceInfo(id: string): Promise<MaintenanceInfo> {
  const record = await requireCopy(id);
  const source = await readSource(record);
  return {
    sourceVersion: source?.version ?? null,
    updateAvailable: isNewer(source, record.gameVersion),
    spaceSavingAvailable: source !== null && await convertibleCopy(record, source, record.copyPath),
  };
}

export async function maintainCopy(
  request: MaintenanceRequest,
  publish: (progress: MaintenanceProgress) => void,
): Promise<Copies> {
  if (current || launchInProgress() || installationInProgress()) throw new AppError('maintenance_busy');
  const job = {
    stop: new AbortController(),
    interruptible: request.operation === 'update' || request.operation === 'compact',
  };
  current = job;
  const signal = job.stop.signal;
  const report = (phase: MaintenanceProgress['phase'], doneBytes = 0, totalBytes = 0): void => {
    if (phase === 'applying') job.interruptible = false;
    publish({ id: request.id, operation: request.operation, phase, doneBytes, totalBytes });
  };
  report('checking');

  try {
    const record = await requireCopy(request.id);
    const root = await checkedRoot(record);
    if (await gameProcessRunning(signal) || await labServerUses(root)) throw new AppError('maintenance_busy');
    signal.throwIfAborted();

    switch (request.operation) {
      case 'check':
        return await recordCheck(record, record.stockBackupPath);
      case 'repair':
        return await repair(record, root, () => report('applying'));
      case 'update':
        return await updateFromSource(record, root, signal, report);
      case 'compact':
        return await compactCopy(record, root, signal, report);
      case 'delete':
        report('applying');
        return await remove(record, root, request.deleteData);
    }
  } catch (error) {
    if (signal.aborted) throw new AppError('maintenance_cancelled');
    if (error instanceof AppError) throw error;
    console.error('[copies] maintenance failed:', request.operation, error);
    throw new AppError('maintenance_failed');
  } finally {
    current = null;
  }
}

async function requireCopy(id: string): Promise<InstallRecord> {
  const record = (await listCopies()).copies.find((copy) => copy.id === id);
  if (!record) throw new AppError('copy_not_found');
  return record;
}

async function readSource(record: InstallRecord): Promise<GameFolderInspection | null> {
  if (!record.sourcePath) return null;
  try {
    const game = await inspectGameFolder(record.sourcePath);
    return game.missingFiles.length > 0 ? null : game;
  } catch (error) {
    if (error instanceof AppError) return null;
    throw error;
  }
}

function isNewer(source: GameFolderInspection | null, version: string | null): boolean {
  return !!source?.version && !!version && compareVersions(source.version, version) > 0;
}

async function checkedRoot(record: InstallRecord): Promise<string> {
  const root = await safeFolder(record.copyPath);
  const backup = await canonicalCopyPath(record.stockBackupPath);
  if (relative(join(root, STOCK_BACKUP_FOLDER), backup) !== '') throw new AppError('maintenance_location');
  if (record.sourcePath) {
    const source = await canonicalCopyPath(record.sourcePath);
    if (copyPathContains(source, root) || copyPathContains(root, source)) throw new AppError('maintenance_location');
  }
  return root;
}

async function safeFolder(path: string): Promise<string> {
  const root = await canonicalCopyPath(path);
  if (!isAbsolute(path) || root === parse(root).root || isInSteamLibrary(root) ||
      copyPathContains(root, await canonicalCopyPath(app.getAppPath())) ||
      copyPathContains(root, await canonicalCopyPath(app.getPath('userData')))) {
    throw new AppError('maintenance_location');
  }
  if ((await fileInfo(path))?.isSymbolicLink()) throw new AppError('maintenance_location');
  return root;
}

async function labServerUses(root: string): Promise<boolean> {
  const lab = await readInstalledLab().catch(() => null);
  if (!lab || relative(lab.copyPath, root) !== '') return false;
  try {
    const response = await fetch(labStatusUrl(lab.port), { signal: AbortSignal.timeout(800) });
    return response.ok && (await response.json() as { app?: string }).app === 'wto-server';
  } catch {
    return false;
  }
}

async function recordCheck(record: InstallRecord, folder: string): Promise<Copies> {
  const check = await checkPatches(folder, record.dataPath);
  return updateCopyRecord(record.id, (copy) => ({
    ...copy, unavailablePatches: check.unavailable, lastCheckedAt: new Date().toISOString(),
  }));
}

async function repair(record: InstallRecord, root: string, applying: () => void): Promise<Copies> {
  return changeCopyFiles(root, async (incoming) => {
    const files = Object.values(GAME_FILES);
    for (const file of files) await stageBackup(record.stockBackupPath, file, join(incoming, file));
    applying();
    return { replace: files, remove: [] };
  }, listCopies);
}

type Report = (phase: MaintenanceProgress['phase'], doneBytes?: number, totalBytes?: number) => void;

async function updateFromSource(record: InstallRecord, root: string, signal: AbortSignal, report: Report): Promise<Copies> {
  const game = await readSource(record);
  if (!game || !isNewer(game, record.gameVersion)) throw new AppError('maintenance_no_update');

  const dataPath = await canonicalCopyPath(record.dataPath);
  const plan = await planCopy(game.path);
  const inventory = plan.files.map((entry) => entry.relativePath);
  const found = new Set(inventory.map(key));
  const linked = record.hardlinkedFiles ?? [];
  const linkedPaths = new Set(linked.map(key));
  const remove = [...new Set([...(record.sourceFiles ?? []), ...linked])].filter((name) => !found.has(key(name)));
  const changed: CopyPlan['files'][number][] = [];
  for (const file of plan.files) {
    signal.throwIfAborted();
    const target = await scopedInstallFile(dataPath, root, file.relativePath);
    const old = await fileInfo(target);
    if (linkedPaths.has(key(file.relativePath)) || !old?.isFile() || old.size !== file.bytes) {
      changed.push(file);
    } else if (Math.trunc(old.mtimeMs) !== Math.trunc(file.modifiedAt)) {
      const [targetHash, sourceHash] = await Promise.all([
        fileHash(target, signal), fileHash(join(game.path, file.relativePath), signal),
      ]);
      if (targetHash !== sourceHash) changed.push(file);
    }
  }
  for (const file of remove) await scopedInstallFile(dataPath, root, file);

  signal.throwIfAborted();
  const check = await checkPatches(game.path, record.dataPath);
  signal.throwIfAborted();
  const copy: CopyPlan = {
    files: changed,
    folders: [...new Set(changed.map(({ relativePath }) => dirname(relativePath)))],
    totalBytes: changed.reduce((total, file) => total + file.bytes, 0),
  };
  return changeCopyFiles(root, async (incoming) => {
    report('copying', 0, copy.totalBytes);
    let lastReport = 0;
    await copyPlannedFiles(game.path, incoming, copy, signal, ({ doneBytes }) => {
      if (doneBytes === copy.totalBytes || Date.now() - lastReport >= 250) {
        lastReport = Date.now();
        report('copying', doneBytes, copy.totalBytes);
      }
    });
    const stockFiles = Object.values(GAME_FILES).map((file) => join(STOCK_BACKUP_FOLDER, file));
    for (const file of Object.values(GAME_FILES)) {
      signal.throwIfAborted();
      await stageBackup(game.path, file, join(incoming, STOCK_BACKUP_FOLDER, file));
    }
    for (const file of plan.files) {
      signal.throwIfAborted();
      const info = await fileInfo(join(game.path, file.relativePath));
      if (!info?.isFile() || info.size !== file.bytes || info.mtimeMs !== file.modifiedAt) {
        throw new AppError('maintenance_source_changed');
      }
    }
    signal.throwIfAborted();
    report('applying', copy.totalBytes, copy.totalBytes);
    return { replace: [...changed.map(({ relativePath }) => relativePath), ...stockFiles], remove };
  }, () => updateCopyRecord(record.id, (latest) => ({
    ...latest, gameVersion: game.version, unavailablePatches: check.unavailable,
    lastCheckedAt: new Date().toISOString(), sourceFiles: inventory,
    ...(linked.length ? { hardlinkedFiles: [] } : {}),
  })));
}

function key(path: string): string {
  const name = normalize(path);
  return process.platform === 'win32' ? name.toLowerCase() : name;
}

async function scopedInstallFile(dataPath: string, root: string, name: string): Promise<string> {
  const target = await stagedPath(root, name);
  if (copyPathContains(join(root, dirname(STOCK_BACKUP_FOLDER)), target) ||
      copyPathContains(dataPath, target)) {
    throw new AppError('maintenance_location');
  }
  return target;
}

async function convertibleCopy(record: InstallRecord, source: GameFolderInspection, root: string): Promise<boolean> {
  return record.method === 'copy' && source.version === record.gameVersion &&
    hasHardlinkEvidence(source.version) && await sameVolume(source.path, root);
}

async function compactCopy(record: InstallRecord, root: string, signal: AbortSignal, report: Report): Promise<Copies> {
  const source = await readSource(record);
  if (!source || !await convertibleCopy(record, source, root) ||
      (await inspectGameFolder(root)).version !== source.version) {
    throw new AppError('hardlink_unavailable');
  }

  const plan = await planCopy(source.path);
  const candidates = plan.files.flatMap(({ relativePath, bytes }) => {
    const evidence = hardlinkResource(source.version, relativePath, bytes);
    return evidence ? [{ relativePath, evidence }] : [];
  });
  const total = candidates.reduce((bytes, file) => bytes + file.evidence.bytes, 0);
  const dataPath = await canonicalCopyPath(record.dataPath);
  const linked = new Map((record.hardlinkedFiles ?? []).map((path) => [key(path), path]));
  return changeCopyFiles(root, async (incoming) => {
    const replacements: string[] = [];
    const unchanged = new Map<string, BigIntStats>();
    let checked = 0;
    let matches = 0;
    let lastReport = 0;
    report('checking', 0, total);
    for (const { relativePath, evidence } of candidates) {
      const target = await scopedInstallFile(dataPath, root, relativePath);
      const original = join(source.path, relativePath);
      const copyStamp = await verifyHardlinkResource(target, evidence, signal);
      const sourceStamp = copyStamp ? await verifyHardlinkResource(original, evidence, signal) : null;
      if (copyStamp && sourceStamp) {
        if (!sameResource(copyStamp, sourceStamp)) {
          const staged = join(incoming, relativePath);
          await mkdir(dirname(staged), { recursive: true });
          const stagedStamp = await linkVerifiedResource(original, staged, sourceStamp);
          unchanged.set(target, copyStamp);
          unchanged.set(staged, stagedStamp);
          replacements.push(relativePath);
        }
        linked.set(key(relativePath), relativePath);
        matches += 1;
      }
      checked += evidence.bytes;
      if (checked === total || Date.now() - lastReport >= 250) {
        lastReport = Date.now();
        report('checking', checked, total);
      }
    }
    if (!matches) throw new AppError('hardlink_no_match');

    signal.throwIfAborted();
    if ((await readSource(record))?.version !== source.version) throw new AppError('hardlink_file_changed');
    for (const [path, stamp] of unchanged) {
      signal.throwIfAborted();
      if (!sameResource(stamp, await lstat(path, { bigint: true }))) throw new AppError('hardlink_file_changed');
    }
    signal.throwIfAborted();
    report('applying', total, total);
    return { replace: replacements, remove: [] };
  }, () => updateCopyRecord(record.id, (latest) => ({ ...latest, hardlinkedFiles: [...linked.values()] })));
}

async function stageBackup(folder: string, file: string, target: string): Promise<void> {
  await mkdir(dirname(target), { recursive: true });
  const source = join(folder, file);
  if (!(await fileInfo(source))?.isFile()) throw new AppError('maintenance_location');
  await copyFile(source, target);
}

async function remove(record: InstallRecord, root: string, deleteData: boolean): Promise<Copies> {
  const data = deleteData ? await safeFolder(record.dataPath) : await canonicalCopyPath(record.dataPath);
  const source = record.sourcePath ? await canonicalCopyPath(record.sourcePath) : null;
  if (deleteData && ((source && (copyPathContains(data, source) || copyPathContains(source, data))) ||
      (relative(data, root) !== '' && copyPathContains(data, root)))) {
    throw new AppError('maintenance_location');
  }
  if (!deleteData && copyPathContains(root, data)) {
    await removeExcept(root, data);
  } else {
    await rm(root, { recursive: true, force: true });
  }
  if (deleteData && !copyPathContains(root, data)) await rm(data, { recursive: true, force: true });
  return removeCopyRecord(record.id);
}

/** Keep the data folder in place when it was chosen inside this copy. */
async function removeExcept(folder: string, kept: string): Promise<void> {
  if (relative(folder, kept) === '' || !(await fileInfo(folder))) return;
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (copyPathContains(path, kept)) {
      if (!entry.isDirectory()) throw new AppError('maintenance_location');
      await removeExcept(path, kept);
    } else {
      await rm(path, { recursive: true, force: true });
    }
  }
}
