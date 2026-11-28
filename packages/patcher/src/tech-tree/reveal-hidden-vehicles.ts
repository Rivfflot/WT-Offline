/**
 * Show the tech-tree vehicles the live game hides until they are researched or on sale (user
 * quote 98: e.g. the German Maus and Panther II).
 *
 * char.vromfs.bin config/shop.blk: country -> branch -> column -> vehicle (grouped vehicles one
 * level deeper). The stock UI hides a vehicle (gui.vromfs.bin scripts/unit/unit.nut
 * isVisibleInShop) when its entry has
 *   showOnlyWhenResearch:b              until the player researches it (2.61.0.37: 22
 *                                       vehicles, among them the Maus and the Panther II)
 *   showOnlyWhenAvailableForPurchase:b  except while a promotion sells it (74 premium vehicles)
 *   showOnlyWhenBought:b                unless the player owns it (208)
 * The first two are removed, so the stock rule shows those vehicles.
 *
 * showOnlyWhenBought stays: it marks vehicles that are not part of the tree for anyone who has
 * not been given them: event and promotion prizes, mission copies of tree vehicles (nt_f_4e,
 * f_4e_event ...), the drones of the premium columns, the floatplanes that come with ships,
 * and the launchers of the split air-defence systems (lab round 20, user feedback).
 */
import type { BlkBlock } from '@wto/blk';

export const SHOP_PATH = 'config/shop.blk';

const HIDING_FLAGS = new Set(['showOnlyWhenResearch', 'showOnlyWhenAvailableForPurchase']);

/** Remove the hiding flags in place; returns how many vehicles were hidden before. */
export function revealHiddenVehicles(shop: BlkBlock): number {
  let revealed = 0;
  for (const entry of shopEntries(shop)) {
    const kept = entry.params.filter((param) => !HIDING_FLAGS.has(param.name));
    if (kept.length === entry.params.length) continue;
    entry.params = kept;
    revealed++;
  }
  return revealed;
}

/** Every block below the countries: branches, columns, groups and vehicles. */
function shopEntries(shop: BlkBlock): BlkBlock[] {
  const entries: BlkBlock[] = [];
  const walk = (block: BlkBlock): void => {
    for (const entry of block.blocks) {
      entries.push(entry);
      walk(entry);
    }
  };
  for (const country of shop.blocks) walk(country);
  return entries;
}
