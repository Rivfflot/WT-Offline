/**
 * Offline store bundle GUIDs for config/gui.blk `bundles/guid`.
 *
 * The game opens a gift vehicle's own store page only when `getBundleId(<entitlement>)` finds a
 * GUID for it (scripts/onlineShop/onlineShopModel.nut showUnitGoods → doBrowserPurchaseByGuid);
 * the URL then comes from the local service's item_info.php `url` field. Every vehicle carrying
 * `gift` in char.vromfs.bin config/wpcost.blk gets `stableGuid(wto_pack_<vehicle>)`, and every
 * multi-vehicle pack listed in the local service's tuning/store.jsonc gets `stableGuid(<pack id>)`;
 * entries the store does not sell are never looked up, so registering extra ones is harmless.
 */
import { existsSync, readFileSync } from 'node:fs';
import { singleVehiclePackId, stableGuid, type BlkBlock } from '@wto/blk';
import { parseJsonc } from '@wto/jsonc';
import { readPackBlk } from '../pack-edit.ts';

export const WPCOST_PATH = 'config/wpcost.blk';

export function offlinePackBundleGuids(charPack: Uint8Array, storeTuningPath: string): Array<readonly [string, string]> {
  const ids = new Set<string>();
  for (const vehicle of giftVehicles(readPackBlk(charPack, WPCOST_PATH))) ids.add(singleVehiclePackId(vehicle));
  for (const id of multiVehiclePackIds(storeTuningPath)) ids.add(id);
  return [...ids].sort().map((id) => [id, stableGuid(id)] as const);
}

function giftVehicles(wpcost: BlkBlock): string[] {
  return wpcost.blocks.filter((unit) => unit.params.some((param) => param.name === 'gift')).map((unit) => unit.name);
}

/** Pack ids of `vehiclePacks.multiVehiclePacks` in tuning/store.jsonc. */
function multiVehiclePackIds(storeTuningPath: string): string[] {
  if (!existsSync(storeTuningPath)) return [];
  const tuning = parseJsonc(readFileSync(storeTuningPath, 'utf8')) as {
    readonly vehiclePacks?: { readonly multiVehiclePacks?: ReadonlyArray<{ readonly id?: unknown }> };
  };
  const packs = tuning.vehiclePacks?.multiVehiclePacks ?? [];
  return packs.map((pack, index) => {
    if (typeof pack.id !== 'string' || pack.id === '') {
      throw new Error(`${storeTuningPath}: vehiclePacks.multiVehiclePacks[${index}].id must be a non-empty string`);
    }
    return pack.id;
  });
}
