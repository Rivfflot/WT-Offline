/**
 * Decal and attachable layouts in the profile:
 *
 *   decals{ <vehicle>{ <skin>{ <slot params ...> skin_condition:r camo_scale:r camo_rotation:r } } }
 *   attachables{ <vehicle>{ <skin>{ ... } } }
 *
 * The client keeps each block whole as its own copy (aces.exe: profile "decals" -> save data
 * +0x140, "attachables" -> +0x160) and edits it in the customization window; the local service
 * only stores what the client sends, per vehicle and skin.
 */
import { ensureBlock, findBlock, type BlkBlock } from '@wto/blk';

export type DecorLayoutKind = 'decals' | 'attachables';

/** The layouts of one kind, as the client keeps them (a root holding the vehicle blocks). */
export function decorLayouts(profile: BlkBlock, kind: DecorLayoutKind): BlkBlock {
  return { name: '', params: [], blocks: structuredClone(findBlock(profile, kind)?.blocks ?? []) };
}

/** Replace the given skins' layouts: changes = { <vehicle>{ <skin>{ ... } } }. */
export function saveDecorLayouts(profile: BlkBlock, kind: DecorLayoutKind, changes: BlkBlock): void {
  const layouts = ensureBlock(profile, kind);
  for (const vehicle of changes.blocks) {
    const saved = ensureBlock(layouts, vehicle.name);
    for (const skin of vehicle.blocks) {
      const copy = structuredClone(skin);
      const index = saved.blocks.findIndex((existing) => existing.name === skin.name);
      if (index >= 0) saved.blocks[index] = copy;
      else saved.blocks.push(copy);
    }
  }
}
