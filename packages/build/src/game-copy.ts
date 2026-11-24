/**
 * Files the build reads from a stock game folder and writes into the game copy, and the
 * checks that keep it from writing where it must not (working-rules 9: never the Steam
 * installation, never the folder it reads from).
 */
import { realpathSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

export const GAME_FILES = {
  charPack: 'char.vromfs.bin',
  mainPack: 'aces.vromfs.bin',
  guiPack: 'gui.vromfs.bin',
  executable: join('win64', 'aces.exe'),
} as const;

export function assertWritableCopy(stockFolder: string, copyFolder: string): void {
  const stock = canonical(stockFolder);
  const copy = canonical(copyFolder);
  if (copy === stock) throw new Error('the output folder is the folder the stock files are read from');
  if (copy.toLowerCase().split(sep).includes('steamapps')) {
    throw new Error(`refusing to write into a Steam library: ${copy}`);
  }
}

function canonical(folder: string): string {
  try {
    return realpathSync(folder);
  } catch {
    return resolve(folder);
  }
}
