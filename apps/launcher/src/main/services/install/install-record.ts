import { randomUUID } from 'node:crypto';
import { access, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { app } from 'electron';
import { GAME_FILES, isInSteamLibrary } from '@wto/patcher';
import { AppError } from '@shared/errors.ts';
import { CopiesSchema, type Copies, type InstallRecord } from '@shared/schemas/install.ts';
import { readJsonOr, writeJsonAtomic } from '../../util/atomic-json.ts';

export const COPIES_FILENAME = 'copies.json';
const EMPTY: Copies = { formatVersion: 1, current: null, copies: [] };

let pending: Promise<void> = Promise.resolve();

function recordPath(): string {
  return join(app.getPath('userData'), COPIES_FILENAME);
}

async function readRegistry(): Promise<Copies> {
  return CopiesSchema.parse(await readJsonOr(recordPath(), EMPTY));
}

export async function listCopies(): Promise<Copies> {
  try {
    return await readRegistry();
  } catch (error) {
    console.warn('[copies] could not read the copy registry:', error);
    return EMPTY;
  }
}

export async function readInstallRecord(): Promise<InstallRecord | null> {
  const registry = await listCopies();
  return registry.copies.find(({ id }) => id === registry.current) ?? null;
}

export function createCopyDraft(): { id: string; dataPath: string } {
  const id = randomUUID();
  return { id, dataPath: join(app.getPath('userData'), 'copies', id, 'data') };
}

export async function requireAvailableCopy(id: string, copyPath: string, dataPath: string): Promise<void> {
  await requireUniquePaths(await readRegistry(), id, copyPath, dataPath);
}

export async function writeInstallRecord(record: InstallRecord): Promise<void> {
  await changeRegistry(async (registry) => {
    await requireUniquePaths(registry, record.id, record.copyPath, record.dataPath);
    return { ...registry, current: record.id, copies: [...registry.copies, record] };
  });
}

export function setCurrentCopy(id: string): Promise<Copies> {
  return changeRegistry((registry) => {
    if (!registry.copies.some((copy) => copy.id === id)) throw new AppError('copy_not_found');
    return { ...registry, current: id };
  });
}

export function updateCopyRecord(id: string, change: (record: InstallRecord) => InstallRecord): Promise<Copies> {
  return changeRegistry((registry) => {
    if (!registry.copies.some((record) => record.id === id)) throw new AppError('copy_not_found');
    return { ...registry, copies: registry.copies.map((record) => record.id === id ? change(record) : record) };
  });
}

export function removeCopyRecord(id: string): Promise<Copies> {
  return changeRegistry((registry) => {
    const copies = registry.copies.filter((record) => record.id !== id);
    return { ...registry, copies, current: registry.current === id ? copies[0]?.id ?? null : registry.current };
  });
}

export function renameCopy(id: string, name: string): Promise<Copies> {
  return updateCopyRecord(id, (record) => ({ ...record, name }));
}

export async function copyFolderMissing(copyPath: string): Promise<boolean> {
  for (const file of Object.values(GAME_FILES)) {
    try {
      await access(join(copyPath, file));
    } catch {
      return true;
    }
  }
  return false;
}

/** Attach live `folderMissing` status to each registered copy without modifying `copies.json`. */
export async function hydrateCopiesStatus(registry: Copies): Promise<Copies> {
  const copies = await Promise.all(registry.copies.map(async (copy) => {
    const missing = await copyFolderMissing(copy.copyPath);
    const { folderMissing: _old, ...base } = copy;
    return missing ? { ...base, folderMissing: true } : base;
  }));
  return { ...registry, copies };
}

export function relocateCopyRecord(
  id: string,
  next: { readonly copyPath: string; readonly stockBackupPath: string; readonly gameVersion: string | null },
): Promise<Copies> {
  return changeRegistry(async (registry) => {
    const current = registry.copies.find((copy) => copy.id === id);
    if (!current) throw new AppError('copy_not_found');
    const resolvedCopy = await canonicalCopyPath(next.copyPath);
    const resolvedData = await canonicalCopyPath(current.dataPath);
    if (overlaps(resolvedCopy, resolvedData) && copyPathContains(next.stockBackupPath, resolvedData)) {
      throw new AppError('copy_location_in_use');
    }
    for (const existing of registry.copies) {
      if (existing.id === id) continue;
      const used = await Promise.all([canonicalCopyPath(existing.copyPath), canonicalCopyPath(existing.dataPath)]);
      if (used.some((other) => overlaps(resolvedCopy, other))) {
        throw new AppError('copy_location_in_use');
      }
    }
    return {
      ...registry,
      copies: registry.copies.map((record) => {
        if (record.id !== id) return record;
        const { steamLibraryConfirmation: _staleSteam, folderMissing: _staleMissing, ...rest } = record;
        return {
          ...rest,
          copyPath: next.copyPath,
          stockBackupPath: next.stockBackupPath,
          gameVersion: next.gameVersion,
        };
      }),
    };
  });
}

/** Serialize writes so switching, renaming and completing an installation preserve each other. */
function changeRegistry(change: (registry: Copies) => Promise<Copies> | Copies): Promise<Copies> {
  const operation = pending.then(async () => {
    try {
      const next = await change(await readRegistry());
      const sanitized: Copies = {
        ...next,
        copies: next.copies.map(({ folderMissing: _ignored, ...rest }) => rest),
      };
      const updated = CopiesSchema.parse(sanitized);
      await writeJsonAtomic(recordPath(), updated);
      return updated;
    } catch (error) {
      if (error instanceof AppError) throw error;
      console.error('[copies] could not update the copy registry:', error);
      throw new AppError('copies_write_failed');
    }
  });
  pending = operation.then(() => undefined, () => undefined);
  return operation;
}

async function requireUniquePaths(registry: Copies, id: string, copyPath: string, dataPath: string): Promise<void> {
  const paths = await Promise.all([canonicalCopyPath(copyPath), canonicalCopyPath(dataPath)]);
  for (const existing of registry.copies) {
    const used = await Promise.all([canonicalCopyPath(existing.copyPath), canonicalCopyPath(existing.dataPath)]);
    if (id === existing.id || paths.some((path) => used.some((other) => overlaps(path, other)))) {
      throw new AppError('copy_location_in_use');
    }
  }
}

export function copyPathContains(parent: string, child: string): boolean {
  const remainder = relative(parent, child);
  return !isAbsolute(remainder) && remainder !== '..' && !remainder.startsWith('..' + sep);
}

export function steamLibraryNeedsConfirmation(record: InstallRecord, copyPath: string, dataPath: string): boolean {
  if (![record.copyPath, record.dataPath, copyPath, dataPath].some(isInSteamLibrary)) return false;
  const confirmed = record.steamLibraryConfirmation;
  return !confirmed || relative(confirmed.copyPath, copyPath) !== '' || relative(confirmed.dataPath, dataPath) !== '';
}

function overlaps(left: string, right: string): boolean {
  return copyPathContains(left, right) || copyPathContains(right, left);
}

/** Resolve junctions in a path even when its final folders have yet to be made. */
export async function canonicalCopyPath(path: string): Promise<string> {
  const absolute = resolve(path);
  try {
    return await realpath(absolute);
  } catch {
    const parent = dirname(absolute);
    return parent === absolute ? absolute : join(await canonicalCopyPath(parent), relative(parent, absolute));
  }
}
