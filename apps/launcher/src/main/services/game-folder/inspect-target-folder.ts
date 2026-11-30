import { readdir, stat, statfs } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { isInSteamLibrary } from '@wto/patcher';
import type { TargetFolderInspection } from '@shared/schemas/install.ts';
import { canonicalCopyPath, listCopies } from '../install/install-record.ts';

const DEFAULT_SUBFOLDER = 'WTOffline';
const SUBFOLDER_PATTERN = /^wtoffline(?:[-_].+)?$/i;
const MAX_DUPLICATE_SUFFIX = 99;

/**
 * Look at the exact folder for the game copy (install by copying): it must be new or
 * empty, must not overlap the stock installation, and the drive must have room. Only reads.
 */
export async function inspectTargetFolder(path: string, stockPath: string): Promise<TargetFolderInspection> {
  const [target, stock] = await Promise.all([canonicalCopyPath(path), canonicalCopyPath(stockPath)]);
  return {
    path,
    resolvedPath: target,
    problem: await targetProblem(target, stock),
    inSteamLibrary: isInSteamLibrary(path) || isInSteamLibrary(target),
    freeBytes: await freeBytes(target),
    sameDriveAsStock: await sameVolume(target, stock),
  };
}

/**
 * Resolve a player-picked parent folder into a dedicated `WTOffline` subfolder (falling back to
 * `WTOffline-<version>` and `WTOffline-2`, `WTOffline-3`, ... when an earlier folder already has
 * files or is registered), unless the picked folder is already an empty `WTOffline*` directory.
 */
export async function inspectPickedTargetFolder(
  pickedPath: string,
  stockPath: string,
  version: string | null,
): Promise<TargetFolderInspection> {
  const [picked, stock] = await Promise.all([canonicalCopyPath(pickedPath), canonicalCopyPath(stockPath)]);
  if (contains(stock, picked) || contains(picked, stock)) {
    return inspectTargetFolder(pickedPath, stockPath);
  }
  try {
    const info = await stat(picked);
    if (!info.isDirectory()) return inspectTargetFolder(pickedPath, stockPath);
  } catch {
    // Picked folder does not exist yet; still check it directly if it already looks like WTOffline*.
  }

  const registered = await registeredCopyPaths();
  if (SUBFOLDER_PATTERN.test(basename(pickedPath)) && !registered.has(picked.toLowerCase())) {
    const directProblem = await targetProblem(picked, stock);
    if (directProblem === null) return inspectTargetFolder(pickedPath, stockPath);
  }

  const candidateNames = [DEFAULT_SUBFOLDER];
  const safeVersion = version?.replace(/[^0-9A-Za-z._-]/g, '').trim();
  if (safeVersion) candidateNames.push(`${DEFAULT_SUBFOLDER}-${safeVersion}`);
  for (let i = 2; i <= MAX_DUPLICATE_SUFFIX; i += 1) {
    candidateNames.push(`${DEFAULT_SUBFOLDER}-${i}`);
  }

  for (const name of candidateNames) {
    const candidate = join(pickedPath, name);
    const resolvedCandidate = await canonicalCopyPath(candidate);
    if (registered.has(resolvedCandidate.toLowerCase())) continue;
    const problem = await targetProblem(resolvedCandidate, stock);
    if (problem === null) return inspectTargetFolder(candidate, stockPath);
  }
  return inspectTargetFolder(join(pickedPath, DEFAULT_SUBFOLDER), stockPath);
}

async function registeredCopyPaths(): Promise<Set<string>> {
  try {
    const { copies } = await listCopies();
    const resolved = await Promise.all(copies.map((entry) => canonicalCopyPath(entry.copyPath).catch(() => entry.copyPath)));
    return new Set(resolved.map((folder) => folder.toLowerCase()));
  } catch {
    return new Set();
  }
}

/** Compare actual volumes, including directories reached through junctions. */
export async function sameVolume(left: string, right: string): Promise<boolean> {
  const [first, second] = await Promise.all([volumeDevice(left), volumeDevice(right)]);
  return first !== null && first === second;
}

async function volumeDevice(path: string): Promise<bigint | null> {
  for (let folder = resolve(path); ; folder = dirname(folder)) {
    try {
      return (await stat(folder, { bigint: true })).dev || null;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || dirname(folder) === folder) return null;
    }
  }
}

async function targetProblem(target: string, stock: string): Promise<TargetFolderInspection['problem']> {
  if (contains(stock, target) || contains(target, stock)) return 'overlaps_stock';
  let entries: string[];
  try {
    const info = await stat(target);
    if (!info.isDirectory()) return 'not_a_folder';
    entries = await readdir(target);
  } catch {
    return null; // does not exist yet: the copy creates it
  }
  return entries.length ? 'not_empty' : null;
}

/** Whether `inner` is `outer` or lies inside it. */
function contains(outer: string, inner: string): boolean {
  const path = relative(outer.toLowerCase(), inner.toLowerCase());
  return path === '' || (!path.startsWith('..') && !isAbsolute(path));
}

/** Free bytes on the drive of the nearest existing folder at or above `path`. */
export async function freeBytes(path: string): Promise<number | null> {
  for (let folder = path; ; folder = dirname(folder)) {
    try {
      const info = await statfs(folder);
      return info.bavail * info.bsize;
    } catch {
      if (dirname(folder) === folder) return null;
    }
  }
}
