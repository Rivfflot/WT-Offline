/**
 * The features the patch definitions cover (feature inventory rows named in `features`), each
 * once, with the patches behind it. The launcher lists them to show which features a copy has.
 */
import { loadPatches } from '@wto/exepatch';
import { ESSENTIAL_FEATURES } from './essential-features.ts';
import { loadGuiPatches } from './gui-patch-definition.ts';

export interface PatchFeature {
  /** The feature tag, e.g. "K-侦察"; the letter before the dash is the inventory section. */
  readonly tag: string;
  /** A copy cannot run, or cannot stay apart from the online game, without it. */
  readonly essential: boolean;
  /** Ids of the exe and GUI patches tagged with it. */
  readonly patchIds: readonly string[];
}

export function patchFeatures(exePatches: string, guiPatches: string): PatchFeature[] {
  const byTag = new Map<string, string[]>();
  for (const patch of [...loadPatches(exePatches), ...loadGuiPatches(guiPatches)]) {
    for (const tag of patch.features) {
      const ids = byTag.get(tag) ?? [];
      ids.push(patch.id);
      byTag.set(tag, ids);
    }
  }
  return [...byTag.entries()]
    .map(([tag, patchIds]) => ({ tag, essential: ESSENTIAL_FEATURES.has(tag), patchIds }))
    .sort((a, b) => a.tag.localeCompare(b.tag));
}
