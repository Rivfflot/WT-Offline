import type { BigIntStats } from 'node:fs';
import { copyFile, lstat, mkdir } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';
import { compareVersions, GAME_FILES } from '@wto/patcher';
import { AppError } from '@shared/errors.ts';
import type { Copies, GameFolderInspection, InstallRecord } from '@shared/schemas/install.ts';
import type { MaintenanceProgress } from '@shared/schemas/maintenance.ts';
import { inspectGameFolder } from '../game-folder/inspect-game-folder.ts';
import { sameVolume } from '../game-folder/inspect-target-folder.ts';
import { copyPlannedFiles, planCopy, type CopyPlan } from '../install/copy-game.ts';
import { fileHash, hardlinkResource, hasHardlinkEvidence, linkVerifiedResource, sameResource, verifyHardlinkResource } from '../install/hardlink-files.ts';
import { canonicalCopyPath, copyPathContains, listCopies, updateCopyRecord } from '../install/install-record.ts';
import { checkPatches } from '../install/patch-check.ts';
import { STOCK_BACKUP_FOLDER } from '../install/stock-backup.ts';
import { changeCopyFiles, fileInfo, stagedPath } from './change-copy-files.ts';

export type Report = (phase: MaintenanceProgress['phase'], doneBytes?: number, totalBytes?: number) => void;

export async function readSource(record: InstallRecord): Promise<GameFolderInspection | null> {
  if (!record.sourcePath) return null;
  try {
    const game = await inspectGameFolder(record.sourcePath);
    return game.missingFiles.length > 0 ? null : game;
  } catch (error) {
    if (error instanceof AppError) return null;
    throw error;
  }
}

export function isNewer(source: GameFolderInspection | null, version: string | null): boolean {
  return !!source?.version && !!version && compareVersions(source.version, version) > 0;
}

export async function repair(record: InstallRecord, root: string, applying: () => void): Promise<Copies> {
  return changeCopyFiles(root, async (incoming) => {
    const files = Object.values(GAME_FILES);
    for (const file of files) await stageBackup(record.stockBackupPath, file, join(incoming, file));
    applying();
    return { replace: files, remove: [] };
  }, listCopies);
}

export async function updateFromSource(record: InstallRecord, root: string, signal: AbortSignal, report: Report): Promise<Copies> {
  const game = await readSource(record);
  if (!game || !isNewer(game, record.gameVersion)) throw new AppError('maintenance_no_update');

  const dataPath = await canonicalCopyPath(record.dataPath);
  const plan = await planCopy(game.path);
  const inventory = plan.files.map((entry) => entry.relativePath);
  const found = new Set(inventory.map(key));
  const linked = record.hardlinkedFiles ?? [];
  const linkedPaths = new Set(linked.map(key));
  const remove = [...new Set([...(record.sourceFiles ?? []), ...linked])].filter((name) => !found.has(key(name)));
  const copy = await planChangedFiles(game.path, root, dataPath, plan, linkedPaths, signal);
  for (const file of remove) await scopedInstallFile(dataPath, root, file);

  signal.throwIfAborted();
  const check = await checkPatches(game.path, record.dataPath);
  signal.throwIfAborted();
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
    await verifySourceFiles(game.path, plan, signal);
    signal.throwIfAborted();
    report('applying', copy.totalBytes, copy.totalBytes);
    return { replace: [...copy.files.map(({ relativePath }) => relativePath), ...stockFiles], remove };
  }, () => updateCopyRecord(record.id, (latest) => ({
    ...latest, gameVersion: game.version, unavailablePatches: check.unavailable,
    lastCheckedAt: new Date().toISOString(), sourceFiles: inventory,
    ...(linked.length ? { hardlinkedFiles: [] } : {}),
  })));
}

async function planChangedFiles(
  source: string, root: string, dataPath: string, plan: CopyPlan, linked: ReadonlySet<string>, signal: AbortSignal,
): Promise<CopyPlan> {
  const changed: CopyPlan['files'][number][] = [];
  for (const file of plan.files) {
    signal.throwIfAborted();
    const target = await scopedInstallFile(dataPath, root, file.relativePath);
    const old = await fileInfo(target);
    if (linked.has(key(file.relativePath)) || !old?.isFile() || old.size !== file.bytes) {
      changed.push(file);
    } else if (Math.trunc(old.mtimeMs) !== Math.trunc(file.modifiedAt)) {
      const [targetHash, sourceHash] = await Promise.all([
        fileHash(target, signal), fileHash(join(source, file.relativePath), signal),
      ]);
      if (targetHash !== sourceHash) changed.push(file);
    }
  }
  return {
    files: changed,
    folders: [...new Set(changed.map(({ relativePath }) => dirname(relativePath)))],
    totalBytes: changed.reduce((total, file) => total + file.bytes, 0),
  };
}

async function verifySourceFiles(source: string, plan: CopyPlan, signal: AbortSignal): Promise<void> {
  for (const file of plan.files) {
    signal.throwIfAborted();
    const info = await fileInfo(join(source, file.relativePath));
    if (!info?.isFile() || info.size !== file.bytes || info.mtimeMs !== file.modifiedAt) {
      throw new AppError('maintenance_source_changed');
    }
  }
}

export async function convertibleCopy(record: InstallRecord, source: GameFolderInspection, root: string): Promise<boolean> {
  return record.method === 'copy' && source.version === record.gameVersion &&
    hasHardlinkEvidence(source.version) && await sameVolume(source.path, root);
}

export async function compactCopy(record: InstallRecord, root: string, signal: AbortSignal, report: Report): Promise<Copies> {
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

    await verifyStagedLinks(record, source.version, unchanged, signal);
    signal.throwIfAborted();
    report('applying', total, total);
    return { replace: replacements, remove: [] };
  }, () => updateCopyRecord(record.id, (latest) => ({ ...latest, hardlinkedFiles: [...linked.values()] })));
}

async function verifyStagedLinks(
  record: InstallRecord, version: string | null, unchanged: ReadonlyMap<string, BigIntStats>, signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted();
  if ((await readSource(record))?.version !== version) throw new AppError('hardlink_file_changed');
  for (const [path, stamp] of unchanged) {
    signal.throwIfAborted();
    if (!sameResource(stamp, await lstat(path, { bigint: true }))) throw new AppError('hardlink_file_changed');
  }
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

async function stageBackup(folder: string, file: string, target: string): Promise<void> {
  await mkdir(dirname(target), { recursive: true });
  const source = join(folder, file);
  if (!(await fileInfo(source))?.isFile()) throw new AppError('maintenance_location');
  await copyFile(source, target);
}
