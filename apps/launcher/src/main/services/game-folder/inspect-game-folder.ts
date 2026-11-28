import { access, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { executableVersion, GAME_FILES, isInSteamLibrary, verifiedGameVersions } from '@wto/patcher';
import { AppError } from '@shared/errors.ts';
import type { GameFolderInspection } from '@shared/schemas/install.ts';
import { resourcePaths } from '../resources/resource-paths.ts';

/**
 * Look at a folder the player chose as their War Thunder installation: is it one, which version,
 * and is it a Steam library. Only reads.
 */
export async function inspectGameFolder(path: string): Promise<GameFolderInspection> {
  await requireFolder(path);
  const required = Object.values(GAME_FILES);
  const missingFiles: string[] = [];
  for (const file of required) {
    if (!(await exists(join(path, file)))) missingFiles.push(file);
  }
  const resources = resourcePaths();
  return {
    path,
    missingFiles,
    version: missingFiles.includes(GAME_FILES.executable) ? null : await readVersion(join(path, GAME_FILES.executable)),
    verifiedVersions: verifiedGameVersions(resources.exePatches, resources.guiPatches),
    inSteamLibrary: isInSteamLibrary(path),
  };
}

async function readVersion(executablePath: string): Promise<string | null> {
  try {
    return executableVersion(await readFile(executablePath));
  } catch (error) {
    // Not a PE file, or unreadable: the folder is then not a usable installation, which the
    // missing version already says.
    console.warn('[game-folder] reading the executable version failed:', error);
    return null;
  }
}

/** Throws folder_unreadable unless `path` is a folder that can be read. */
export async function requireFolder(path: string): Promise<void> {
  let isFolder = false;
  try {
    isFolder = (await stat(path)).isDirectory();
  } catch (error) {
    console.warn('[game-folder] cannot read', path, error);
  }
  if (!isFolder) throw new AppError('folder_unreadable', { path });
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}
