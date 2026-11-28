import { constants } from 'node:fs';
import { access, copyFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { GAME_FILES } from '@wto/patcher';

/**
 * The stock files every build starts from, kept inside the game copy: the three data packs and
 * the executable the build replaces. After installation the launcher never reads the player's
 * online installation again, so a Steam update of it cannot change the offline copy unnoticed;
 * for an in-place installation these are also the files to put back to undo it.
 */
export const STOCK_BACKUP_FOLDER = join('wtoffline', 'stock');

export function stockBackupPath(copyFolder: string): string {
  return join(copyFolder, STOCK_BACKUP_FOLDER);
}

/**
 * Copies each stock file from the copy into the backup folder, unless the backup already has it:
 * a backed-up file is never replaced, because the copy's own file may be a patched one by then.
 */
export async function backUpStockFiles(copyFolder: string): Promise<string> {
  const backup = stockBackupPath(copyFolder);
  for (const file of Object.values(GAME_FILES)) {
    const kept = join(backup, file);
    if (await exists(kept)) continue;
    await mkdir(dirname(kept), { recursive: true });
    await copyFile(join(copyFolder, file), kept, constants.COPYFILE_EXCL);
  }
  return backup;
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}
