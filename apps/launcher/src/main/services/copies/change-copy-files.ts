import { dirname, isAbsolute, join, normalize, relative, sep } from 'node:path';
import { rawFs } from '../../util/raw-fs.ts';
import { canonicalCopyPath, copyPathContains } from '../install/install-record.ts';

export async function fileInfo(path: string) {
  const fsPromises = rawFs().promises;
  try {
    return await fsPromises.lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return null;
  }
}

export async function stagedPath(root: string, name: string): Promise<string> {
  const part = normalize(name);
  if (!part || part === '.' || isAbsolute(part) || part === '..' || part.startsWith('..' + sep)) {
    throw new Error('Invalid path in the copy inventory: ' + name);
  }
  const path = join(root, part);
  if (!copyPathContains(root, await canonicalCopyPath(dirname(path)))) {
    throw new Error('A directory points outside the copy: ' + path);
  }
  return path;
}

export async function changeCopyFiles<T>(
  root: string,
  prepare: (folder: string) => Promise<{ replace: readonly string[]; remove: readonly string[] }>,
  recordChange: () => Promise<T>,
): Promise<T> {
  const fsPromises = rawFs().promises;
  const work = await fsPromises.mkdtemp(join(dirname(root), '.wto-copy-'));
  const incoming = join(work, 'new');
  const backups = join(work, 'old');
  const changes: Array<{ target: string; saved: string | null; replaced: boolean }> = [];
  let keepBackups = false;
  try {
    const { replace, remove } = await prepare(incoming);
    for (const [paths, add] of [[replace, true], [remove, false]] as const) {
      for (const path of paths) {
        const target = await stagedPath(root, path);
        const old = await fileInfo(target);
        if (old?.isDirectory()) throw new Error('A game file is a directory: ' + target);
        if (!old && !add) continue;
        const entry = { target, saved: null as string | null, replaced: false };
        if (old) {
          const saved = join(backups, path);
          await fsPromises.mkdir(dirname(saved), { recursive: true });
          await fsPromises.rename(target, saved);
          entry.saved = saved;
        }
        changes.push(entry);
        if (add) {
          await fsPromises.mkdir(dirname(target), { recursive: true });
          await fsPromises.rename(join(incoming, path), target);
          entry.replaced = true;
        }
      }
    }
    return await recordChange();
  } catch (error) {
    for (const { target, saved, replaced } of changes.reverse()) {
      try {
        if (replaced) await fsPromises.rm(target, { force: true });
        if (saved) await fsPromises.rename(saved, target);
      } catch (rollbackError) {
        keepBackups = true;
        console.error('[copies] could not restore a file, recovery folder:', work, target, rollbackError);
      }
    }
    throw error;
  } finally {
    if (!keepBackups && relative(dirname(root), dirname(work)) === '') {
      await fsPromises.rm(work, { recursive: true, force: true }).catch((error) => console.warn('[copies] could not clear temporary files:', work, error));
    }
  }
}
