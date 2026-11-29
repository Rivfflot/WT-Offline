import { join, resolve } from 'node:path';
import { app } from 'electron';
import { activeDownloadedPack } from '../patch-pack/pack-store.ts';

/**
 * Where the launcher finds what it ships besides its own code: the patch set (exe, GUI and native
 * definitions and version records, @wto/patcher patch-set.ts) and the network hook library. In development they are this repository's folders.
 *
 * The patch set is the active downloaded adaptation pack when there is a usable one
 * (services/patch-pack/), otherwise the bundled one. A repository checkout uses its own patches/
 * unless WTO_USE_PATCH_PACK=1 is set, so that edits to patches/ take effect while developing.
 */
export interface ResourcePaths {
  /** Root of the patch set. */
  readonly patches: string;
  /** wto_ws.dll, built by native/wto-net/build.ps1. */
  readonly networkHookLibrary: string;
}

export function resourcePaths(): ResourcePaths {
  const bundled = bundledResourcePaths();
  const pack = usesDownloadedPacks() ? activeDownloadedPack() : null;
  return pack ? { ...bundled, patches: pack.root } : bundled;
}

/** The resources that ship with the launcher, ignoring downloaded packs. */
export function bundledResourcePaths(): ResourcePaths {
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

export function usesDownloadedPacks(): boolean {
  return app.isPackaged || process.env['WTO_USE_PATCH_PACK'] === '1';
}
