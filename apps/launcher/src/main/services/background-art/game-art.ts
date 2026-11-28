import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { unzip, type Unzipped } from 'fflate';
import { artCacheFolder } from './art-cache.ts';

/**
 * Background pictures from the game copy: the game's own launcher keeps one per nation in
 * `launcherr.dat` (a zip archive) next to the game. They are extracted into the cache once per
 * archive version. The launcher ships no game pictures.
 *
 *   img/main_window_bg_art.jpg          -> default
 *   img/main_window_bg_art_<nation>.jpg -> <nation>
 */

const ARCHIVE = 'launcherr.dat';
const ENTRY = /^img\/main_window_bg_art(?:_([a-z]+))?\.jpg$/;
/** Picture names are entry suffixes only: lower-case letters. */
export const GAME_ART_NAME = /^[a-z]+$/;
const DEFAULT_NAME = 'default';

function cacheRoot(): string {
  return artCacheFolder('game');
}

let current: { folder: string; names: string[] } | null = null;

/** The picture names available from the copy at `copyPath`; empty when it has no readable archive. */
export async function listGameArt(copyPath: string): Promise<string[]> {
  const archive = join(copyPath, ARCHIVE);
  let key: string;
  try {
    const info = await stat(archive);
    // Size and modification time identify the archive version; a game update replaces it.
    key = `${info.size}-${Math.floor(info.mtimeMs)}`;
  } catch {
    current = null;
    return [];
  }
  const folder = join(cacheRoot(), key);
  try {
    if ((await cachedNames(folder)).length === 0) await extract(archive, folder);
    current = { folder, names: await cachedNames(folder) };
    await removeOtherVersions(key);
    return current.names;
  } catch (error) {
    console.warn('[background-art] extracting the game pictures failed:', error);
    current = null;
    return [];
  }
}

/** The cached file of a picture listed by the last listGameArt call, or null. */
export function gameArtFile(name: string): string | null {
  if (!current || !GAME_ART_NAME.test(name) || !current.names.includes(name)) return null;
  return join(current.folder, `${name}.jpg`);
}

async function cachedNames(folder: string): Promise<string[]> {
  try {
    return (await readdir(folder))
      .filter((file) => file.endsWith('.jpg'))
      .map((file) => file.slice(0, -4))
      .filter((name) => GAME_ART_NAME.test(name))
      .sort();
  } catch {
    return [];
  }
}

async function extract(archive: string, folder: string): Promise<void> {
  const files = await unzipEntries(await readFile(archive));
  await mkdir(folder, { recursive: true });
  for (const [entry, bytes] of Object.entries(files)) {
    const match = ENTRY.exec(entry);
    if (match) await writeFile(join(folder, `${match[1] ?? DEFAULT_NAME}.jpg`), bytes);
  }
}

function unzipEntries(bytes: Uint8Array): Promise<Unzipped> {
  return new Promise((resolve, reject) => {
    unzip(bytes, { filter: (file) => ENTRY.test(file.name) }, (error, files) => (error ? reject(error) : resolve(files)));
  });
}

/** Pictures of archive versions other than `key` are stale. */
async function removeOtherVersions(key: string): Promise<void> {
  const entries = await readdir(cacheRoot()).catch(() => [] as string[]);
  for (const entry of entries) {
    if (entry !== key) await rm(join(cacheRoot(), entry), { recursive: true, force: true });
  }
}
