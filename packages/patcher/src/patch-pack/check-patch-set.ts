/**
 * Check that a patch set folder (patch-set.ts) reads as a whole: every exe, GUI and native
 * definition and every version record parses. Run on the repository's patches/ before packing
 * and on a downloaded pack before the launcher switches to it, so that a malformed file shows up
 * there and not in the middle of a build.
 */
import { loadPatches } from '@wto/exepatch';
import { loadGuiPatches } from '../gui-patch-definition.ts';
import { loadNativeModules } from '../native/native-definition.ts';
import { patchSetFolders } from '../patch-set.ts';
import { loadVersionRecords } from '../version-record.ts';
import { PatchPackError } from './patch-pack-error.ts';

export interface PatchSetSummary {
  readonly exePatches: number;
  readonly guiPatches: number;
  readonly nativeModules: number;
  readonly gameVersions: readonly string[];
}

export function checkPatchSet(root: string): PatchSetSummary {
  const folders = patchSetFolders(root);
  try {
    return {
      exePatches: loadPatches(folders.exe).length,
      guiPatches: loadGuiPatches(folders.gui).length,
      nativeModules: loadNativeModules(folders.native).length,
      gameVersions: loadVersionRecords(folders.versions).map((record) => record.gameVersion),
    };
  } catch (error) {
    throw new PatchPackError('contents', `the patch set does not read: ${(error as Error).message}`);
  }
}
