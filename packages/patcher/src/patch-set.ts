/**
 * A patch set: everything that adapts the game files to the offline version, as one folder.
 * The repository's patches/ is one; the adaptation pack the launcher downloads is another with
 * the same layout.
 *
 *   exe/        exe patch definitions (@wto/exepatch)
 *   gui/        GUI script patch definitions (gui-patch-definition.ts)
 *   native/     native module definitions (native/native-definition.ts)
 *   versions/   version records (version-record.ts)
 */
import { join } from 'node:path';

export interface PatchSetFolders {
  readonly exe: string;
  readonly gui: string;
  readonly native: string;
  readonly versions: string;
}

export function patchSetFolders(root: string): PatchSetFolders {
  return { exe: join(root, 'exe'), gui: join(root, 'gui'), native: join(root, 'native'), versions: join(root, 'versions') };
}
