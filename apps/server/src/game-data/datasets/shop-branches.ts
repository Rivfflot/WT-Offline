/**
 * Dataset: the tech-tree branches of each country.
 *
 * char.vromfs.bin config/shop.blk has one top-level block per country, and under it one block
 * per branch: army, helicopters, aviation, ships, boats (2.61.0.37: China, Sweden and Israel
 * have no naval branches).
 */
import type { Dataset } from './dataset.ts';

const SHOP = 'config/shop.blk';

export type ShopBranches = Readonly<Record<string, readonly string[]>>;

export const shopBranches: Dataset<ShopBranches> = {
  id: 'shop-branches',
  version: 1,
  extract: (source) => Object.fromEntries(source.readBlk('char.vromfs.bin', SHOP).blocks.map((country) => [country.name, country.blocks.map((branch) => branch.name)])),
};
