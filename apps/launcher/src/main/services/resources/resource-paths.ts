import { join, resolve } from 'node:path';
import { app } from 'electron';

/**
 * Where the launcher finds what it ships besides its own code: the patch set (exe, GUI and native
 * definitions and version records, @wto/patcher patch-set.ts) and the network hook library. In development they are this repository's folders.
 */
export interface ResourcePaths {
  /** Root of the patch set. */
  readonly patches: string;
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
    patches: join(repository, 'patches'),
    networkHookLibrary: join(repository, 'build', 'native', 'wto_ws.dll'),
  };
}
