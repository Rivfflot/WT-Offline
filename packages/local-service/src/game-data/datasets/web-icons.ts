/**
 * Dataset: the game's own SVG icons that the local web pages (store and marketplace, shown in
 * the in-game browser; implementation notes) display, taken from the player's
 * ui/atlases.vromfs.bin so nothing of Gaijin's is shipped with the service (local verification):
 *   gameuiskin/<vehicle>_ico.svg   the tech-tree silhouette of a vehicle
 *   gameuiskin/<country>.svg       a country flag (country_usa, ...)
 *
 * All 3349 vehicle icons together are about 26 MB, so only the vehicles the stock game sells
 * for real money are kept: gift vehicles (wpcost.blk gift:t, the store's packs) and
 * marketplace vehicles (shop.blk marketplaceItemdefId).
 */
import { numberField, stringField } from './blk-fields.ts';
import type { Dataset } from './dataset.ts';
import { shopCountryNames, shopEntriesByName } from './shop-tree.ts';

const ATLASES = 'ui/atlases.vromfs.bin';
const VEHICLE_ECONOMY = 'config/wpcost.blk';
const ICON_FOLDER = 'gameuiskin/';

export interface WebIcons {
  /** Vehicle name -> SVG text. */
  readonly vehicles: Readonly<Record<string, string>>;
  /** Country (country_usa, ...) -> SVG text. */
  readonly flags: Readonly<Record<string, string>>;
}

export const webIcons: Dataset<WebIcons> = {
  id: 'web-icons',
  version: 1,
  extract: (source) => {
    const available = new Set(source.listFiles(ATLASES));
    const readIcon = (name: string): string | undefined => {
      const path = `${ICON_FOLDER}${name}.svg`;
      return available.has(path) ? source.readText(ATLASES, path) : undefined;
    };

    const shopEntries = shopEntriesByName(source);
    const vehicles: Record<string, string> = {};
    for (const vehicle of source.readBlk('char.vromfs.bin', VEHICLE_ECONOMY).blocks) {
      const soldForMoney = stringField(vehicle, 'gift') !== undefined
        || numberField(shopEntries.get(vehicle.name), 'marketplaceItemdefId') !== undefined;
      const icon = soldForMoney ? readIcon(`${vehicle.name}_ico`) : undefined;
      if (icon) vehicles[vehicle.name] = icon;
    }

    const flags: Record<string, string> = {};
    for (const country of shopCountryNames(source)) {
      const flag = readIcon(country);
      if (flag) flags[country] = flag;
    }
    return { vehicles, flags };
  },
};
