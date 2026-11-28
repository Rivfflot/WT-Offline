/**
 * Dataset: the countries of the game, in tech-tree order.
 *
 * char.vromfs.bin config/shop.blk has one top-level block per country (country_usa, …).
 * The stock UI builds its own country list the same way (gui.vromfs.bin
 * scripts/shop/shopCountriesList.nut, updateShopCountriesList).
 */
import type { Dataset } from './dataset.ts';
import { shopCountryNames } from './shop-tree.ts';

export const shopCountries: Dataset<readonly string[]> = {
  id: 'shop-countries',
  version: 1,
  extract: shopCountryNames,
};
