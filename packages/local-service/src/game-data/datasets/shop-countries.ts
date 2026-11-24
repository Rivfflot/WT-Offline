/**
 * Dataset: the countries of the game, in tech-tree order.
 *
 * char.vromfs.bin config/shop.blk has one top-level block per country (country_usa, …).
 * The stock UI builds its own country list the same way (gui.vromfs.bin
 * scripts/shop/shopCountriesList.nut, updateShopCountriesList).
 */
import type { Dataset } from './dataset.ts';

const SHOP = 'config/shop.blk';

export const shopCountries: Dataset<readonly string[]> = {
  id: 'shop-countries',
  version: 1,
  extract: (source) => source.readBlk('char.vromfs.bin', SHOP).blocks.map((block) => block.name),
};
