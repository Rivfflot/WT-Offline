import { AppError } from '@shared/errors.ts';
import type { Copies } from '@shared/schemas/install.ts';
import { inspectGameFolder } from '../game-folder/inspect-game-folder.ts';
import { hydrateCopiesStatus, relocateCopyRecord } from '../install/install-record.ts';
import { backUpStockFiles, installStockSource, refreshStockBackup } from '../install/stock-backup.ts';

/**
 * Re-point an existing registered client to its moved folder while keeping its id, name, saves,
 * and data folder intact.
 */
export async function relocateCopy(id: string, newPath: string): Promise<Copies> {
  const game = await inspectGameFolder(newPath);
  if (game.missingFiles.length) throw new AppError('not_a_game_folder', { path: newPath });
  if (game.needsStockSource) throw new AppError('stock_source_invalid');
  const stock = await installStockSource(game.resolvedPath, game.version);
  const stockBackupPath = stock.refresh
    ? await refreshStockBackup(game.resolvedPath)
    : await backUpStockFiles(game.resolvedPath);
  const updated = await relocateCopyRecord(id, {
    copyPath: newPath,
    stockBackupPath,
    gameVersion: game.version,
  });
  return hydrateCopiesStatus(updated);
}
