import { lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { FolderSize } from '@shared/schemas/install.ts';

/**
 * The size of a folder tree, counted the way the copy will copy it: regular files only. Links
 * and junctions are not followed. Asynchronous, so the window stays responsive on a large
 * installation.
 */
export async function measureFolder(root: string): Promise<FolderSize> {
  let bytes = 0;
  let files = 0;
  const pending = [root];
  while (pending.length) {
    const folder = pending.pop()!;
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) pending.push(path);
      else if (entry.isFile()) {
        bytes += (await lstat(path)).size;
        files += 1;
      }
    }
  }
  return { bytes, files };
}
