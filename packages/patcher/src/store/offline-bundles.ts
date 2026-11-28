/**
 * Offline store bundle GUIDs for config/gui.blk `bundles/guid`.
 *
 * The game opens a gift vehicle's own store page only when `getBundleId(<entitlement>)` finds a
 * GUID for it (scripts/onlineShop/onlineShopModel.nut showUnitGoods → doBrowserPurchaseByGuid);
 * the URL then comes from the local server's item_info.php `url` field. Every vehicle carrying
 * `gift` in char.vromfs.bin config/wpcost.blk gets `stableGuid(wto_pack_<vehicle>)`, and every
 * multi-vehicle pack the local server sells gets `stableGuid(<pack id>)`; the caller gives those
 * ids, as the server reads them for the same data folder. Entries the store does not sell are
 * never looked up, so registering extra ones is harmless.
 */
import { singleVehiclePackId, stableGuid, type BlkBlock } from '@wto/blk';
import { readPackBlk } from '../pack-edit.ts';

export const WPCOST_PATH = 'config/wpcost.blk';

export function offlinePackBundleGuids(charPack: Uint8Array, multiVehiclePackIds: readonly string[]): Array<readonly [string, string]> {
  const ids = new Set<string>(multiVehiclePackIds);
  for (const vehicle of giftVehicles(readPackBlk(charPack, WPCOST_PATH))) ids.add(singleVehiclePackId(vehicle));
  return [...ids].sort().map((id) => [id, stableGuid(id)] as const);
}

function giftVehicles(wpcost: BlkBlock): string[] {
  return wpcost.blocks.filter((unit) => unit.params.some((param) => param.name === 'gift')).map((unit) => unit.name);
}
