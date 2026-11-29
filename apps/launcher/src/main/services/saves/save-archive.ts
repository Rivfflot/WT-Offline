import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { z } from 'zod';
import { AppError } from '@shared/errors.ts';
import type { InstallRecord } from '@shared/schemas/install.ts';
import { SaveBackupNameSchema, type SaveBackup } from '@shared/schemas/saves.ts';
import { fileInfo } from '../copies/change-copy-files.ts';
import { canonicalCopyPath, copyPathContains } from '../install/install-record.ts';

const MANIFEST = 'wto-save.json';
const FILES = [
  'save.json', 'profile.blk',
  'cloud-settings/meta.json',
  'cloud-settings/GBT_GENERAL_SETTINGS.blk',
  'cloud-settings/GBT_GENERAL_MACHINE_SETTINGS.blk',
  'cloud-settings/GBT_GENERAL_STORAGE.blk',
] as const;
const LIMIT = 256 * 1024 * 1024;
const Manifest = z.object({ version: z.literal(1), gameVersion: z.string().nullable() });
const SavedInfo = z.object({ formatVersion: z.number().int().positive(), created: z.string(), updated: z.string() });

export interface SaveArchive {
  readonly gameVersion: string | null;
  readonly files: Record<string, Uint8Array>;
}

function saveFolder(copy: InstallRecord, userId: string): string {
  if (!/^\d+$/.test(userId)) throw new AppError('save_not_found');
  return join(copy.dataPath, 'saves', userId);
}

async function checkedSaveFolder(copy: InstallRecord, userId: string): Promise<string> {
  const root = await canonicalCopyPath(copy.dataPath);
  const folder = await canonicalCopyPath(saveFolder(copy, userId));
  if (relative(join(root, 'saves', userId), folder) !== '') throw new AppError('save_archive_invalid');
  return folder;
}

async function readFileIfRegular(file: string, root: string): Promise<Buffer | undefined> {
  const stats = await fileInfo(file);
  if (!stats) return undefined;
  if (!stats.isFile() || !copyPathContains(root, await canonicalCopyPath(dirname(file)))) {
    throw new AppError('save_archive_invalid');
  }
  if (stats.size > LIMIT) throw new AppError('save_archive_invalid');
  return readFile(file);
}

export async function captureSave(copy: InstallRecord, userId: string): Promise<SaveArchive> {
  const source = await checkedSaveFolder(copy, userId);
  const files: SaveArchive['files'] = {};
  for (const name of FILES) {
    const data = await readFileIfRegular(join(source, name), source);
    if (data) files[name] = data;
  }
  const archive = { gameVersion: copy.gameVersion, files };
  validateSave(archive);
  return archive;
}

export function encodeSave(archive: SaveArchive): Uint8Array {
  const manifest = JSON.stringify({ version: 1, gameVersion: archive.gameVersion });
  return zipSync({ ...archive.files, [MANIFEST]: Buffer.from(manifest, 'utf8') });
}

export async function readArchive(path: string): Promise<SaveArchive> {
  try {
    const raw = await readFileIfRegular(path, await canonicalCopyPath(dirname(path)));
    if (!raw) throw new Error('Save archive missing.');
    let expandedSize = 0;
    const files = unzipSync(raw, { filter(file) {
      expandedSize += file.originalSize;
      if (expandedSize > LIMIT || (file.name !== MANIFEST && !(FILES as readonly string[]).includes(file.name))) {
        throw new Error('Unexpected contents in a save archive.');
      }
      return true;
    } });
    const manifest = files[MANIFEST];
    if (!manifest) throw new Error('Save manifest missing.');
    const { gameVersion } = Manifest.parse(JSON.parse(Buffer.from(manifest).toString('utf8')));
    delete files[MANIFEST];
    const archive = { gameVersion, files };
    validateSave(archive);
    return archive;
  } catch (error) {
    console.warn('[saves] could not open a save archive:', error);
    throw new AppError('save_archive_invalid');
  }
}

function validateSave(archive: SaveArchive): void {
  const { files } = archive;
  if (!!files['save.json'] !== !!files['profile.blk']) throw new AppError('save_archive_invalid');
  if (files['save.json']) SavedInfo.parse(JSON.parse(Buffer.from(files['save.json']).toString('utf8')));
}

/** A save file is either replaced completely or the previous file remains available. */
export async function writeArchive(path: string, archive: SaveArchive): Promise<void> {
  const temporary = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temporary, encodeSave(archive), { flag: 'wx' });
    await rename(temporary, path);
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
}

/** Keep the original directory beside the save until its replacement or account edit succeeds. */
export async function changeSaveFolder<T>(copy: InstallRecord, userId: string, operation: (folder: string, work: string) => Promise<T>): Promise<T> {
  const folder = await checkedSaveFolder(copy, userId);
  const parent = dirname(folder);
  await mkdir(parent, { recursive: true });
  const work = await mkdtemp(join(parent, '.wto-save-'));
  const original = join(work, 'original');
  let moved = false;
  let keepOriginal = false;
  try {
    if (await fileInfo(folder)) {
      await rename(folder, original);
      moved = true;
    }
    return await operation(folder, work);
  } catch (error) {
    if (moved) {
      try {
        await rename(original, folder);
      } catch (failure) {
        keepOriginal = true;
        console.error('[saves] could not restore the save directory. The original is at', original, failure);
      }
    }
    throw error;
  } finally {
    if (!keepOriginal && relative(parent, dirname(work)) === '') {
      await rm(work, { recursive: true, force: true }).catch((error) => console.warn('[saves] clearing temporary files failed:', work, error));
    }
  }
}

export async function restoreDirectory(copy: InstallRecord, userId: string, archive: SaveArchive): Promise<void> {
  await changeSaveFolder(copy, userId, async (folder, work) => {
    const staging = join(work, 'incoming');
    await mkdir(staging);
    for (const name of FILES) {
      const bytes = archive.files[name];
      if (!bytes) continue;
      const path = join(staging, name);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, bytes, { flag: 'wx' });
    }
    await rename(staging, folder);
  });
}

async function backupFolder(copy: InstallRecord, userId: string): Promise<string> {
  if (!/^\d+$/.test(userId)) throw new AppError('save_not_found');
  const root = await canonicalCopyPath(copy.dataPath);
  const directory = join(root, 'save-backups', userId);
  if (relative(directory, await canonicalCopyPath(directory)) !== '') throw new AppError('save_archive_invalid');
  return directory;
}

export async function backupList(copy: InstallRecord, userId: string): Promise<SaveBackup[]> {
  const path = await backupFolder(copy, userId);
  if (!(await fileInfo(path))?.isDirectory()) return [];
  const backups: SaveBackup[] = [];
  for (const entry of (await readdir(path, { withFileTypes: true })).sort((a, b) => b.name.localeCompare(a.name))) {
    if (!entry.isFile() || !SaveBackupNameSchema.safeParse(entry.name).success) continue;
    const stats = await fileInfo(join(path, entry.name));
    if (stats) backups.push({
      name: entry.name, createdAt: stats.mtime.toISOString(),
      type: entry.name.split('.')[1] as SaveBackup['type'], size: stats.size,
    });
  }
  return backups;
}

export async function saveBackup(copy: InstallRecord, userId: string, type: SaveBackup['type']): Promise<void> {
  const root = await backupFolder(copy, userId);
  await mkdir(root, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  await writeArchive(join(root, `${stamp}.${type}.${randomUUID()}.zip`), await captureSave(copy, userId));
  if (type === 'launch') {
    const older = (await backupList(copy, userId)).filter((backup) => backup.type === 'launch').slice(10);
    for (const backup of older) await rm(join(root, backup.name), { force: true });
  }
}

export async function archivedBackup(copy: InstallRecord, userId: string, name: string): Promise<SaveArchive> {
  return readArchive(join(await backupFolder(copy, userId), SaveBackupNameSchema.parse(name)));
}
