import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { AppError } from '@shared/errors.ts';

/** A data tree must keep the server's saves, logs and caches inside the selected folder. */
export async function requireUnredirectedData(root: string): Promise<void> {
  const folders = [root];
  for (let folder = folders.pop(); folder !== undefined; folder = folders.pop()) {
    const entries = await readdir(folder, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
      if (folder === root && error.code === 'ENOENT') return [];
      throw error;
    });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) throw new AppError('launch_location');
      if (entry.isDirectory()) folders.push(join(folder, entry.name));
    }
  }
}
