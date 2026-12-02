/**
 * Compute engine addon mount paths for mods shipping 3D models/textures (`client/addon/`)
 * and register them into `aces.vromfs.bin` `config/settings.blk`.
 *
 * Engine behaviour verified in 2.61.0.x aces.exe (0xc90932..0xc92754):
 * - Paths containing `/pkg_user/` skip the mandatory `res/grp_hdr.vromfs.bin` check and
 *   directly scan `%s/res/` for all `.grp` and `.dxp.bin` archives.
 * - Addons that ship a compiled `res/grp_hdr.vromfs.bin` use a dedicated `content/pkg_wto_<id>`
 *   folder so the native grp_hdr loader handles them.
 */
import { appendParam, ensureBlock, type BlkBlock } from '@wto/blk';
import type { DiscoveredMod } from '@wto/mods';

export interface ModAddonMount {
  readonly modId: string;
  /** Relative folder inside the game copy, e.g. `content/pkg_user/example_mod`. */
  readonly mountFolder: string;
  /** Absolute source folder `<modRoot>/client/addon`. */
  readonly sourceDir: string;
}

export function addonMountFolderForMod(mod: DiscoveredMod): string {
  const safeName = mod.manifest.id.replace(/[^a-z0-9_-]/g, '_');
  return mod.content.addonHasGrpHdr
    ? `content/pkg_wto_${safeName}`
    : `content/pkg_user/${safeName}`;
}

export function collectModAddonMounts(mods: readonly DiscoveredMod[]): ModAddonMount[] {
  const mounts: ModAddonMount[] = [];
  for (const mod of mods) {
    if (!mod.content.hasClientAddon) continue;
    mounts.push({
      modId: mod.manifest.id,
      mountFolder: addonMountFolderForMod(mod),
      sourceDir: `${mod.rootDir}/client/addon`,
    });
  }
  return mounts;
}

export function registerModAddonsInSettings(settingsRoot: BlkBlock, mountFolders: readonly string[]): void {
  if (mountFolders.length === 0) return;
  for (const blockName of ['addons', 'addons_no_check', 'addonsWithBasePath'] as const) {
    const block = ensureBlock(settingsRoot, blockName);
    const existing = new Set(
      block.params
        .filter((param) => param.name === 'folder' && param.value.type === 'string')
        .map((param) => (param.value as { readonly type: 'string'; readonly value: string }).value.toLowerCase()),
    );
    for (const folder of mountFolders) {
      if (existing.has(folder.toLowerCase())) continue;
      appendParam(block, 'folder', { type: 'string', value: folder });
      existing.add(folder.toLowerCase());
    }
  }
}
