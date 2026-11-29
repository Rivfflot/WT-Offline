import { join, resolve } from 'node:path';
import { app } from 'electron';

/**
 * Where the launcher finds what it ships besides its own code: the patch definitions, the version
 * records and the network hook library. In development they are this repository's folders.
 */
export interface ResourcePaths {
  readonly exePatches: string;
  readonly guiPatches: string;
  /** One record per adapted game version (@wto/patcher version-record.ts). */
  readonly versionRecords: string;
  /** wto_ws.dll, built by native/wto-net/build.ps1. */
  readonly networkHookLibrary: string;
}

export function resourcePaths(): ResourcePaths {
  if (app.isPackaged) {
    // The packaged layout is decided with the installer build; nothing ships it yet.
    throw new Error('resource paths of a packaged launcher are not defined yet');
  }
  // The app path is apps/launcher; the repository is two levels up.
  const repository = resolve(app.getAppPath(), '..', '..');
  return {
    exePatches: join(repository, 'patches', 'exe'),
    guiPatches: join(repository, 'patches', 'gui'),
    versionRecords: join(repository, 'patches', 'versions'),
    networkHookLibrary: join(repository, 'build', 'native', 'wto_ws.dll'),
  };
}
