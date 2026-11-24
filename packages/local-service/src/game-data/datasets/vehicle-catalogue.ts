/**
 * Dataset: every vehicle's research and purchase facts.
 *
 * The client takes a vehicle's economy from char.vromfs.bin config/wpcost.blk (gui.vromfs.bin
 * scripts/unit/unit.nut initOnce; the native status function reads the same file,
 * implementation notes): one block per vehicle with
 *   country:t       the country whose tech tree and ranks it belongs to
 *   unitClass:t     exp_fighter, exp_tank, ... (the vehicle type, implementation notes)
 *   rank:i
 *   reqAir:t        the vehicle that has to be researched before it
 *   reqExp:i        research points needed
 *   value:i         price in silver lions
 *   costGold:i      price in golden eagles
 *   premPackAir:b, gift:t, event:t, researchType:t   premium, gift, event and squadron vehicles
 * config/shop.blk places vehicles in the tech tree (country -> branch -> column -> vehicle,
 * grouped vehicles one level deeper) and adds per-vehicle entries that matter here:
 *   reqUnlock:t     an unlock from config/unlocks.blk the player must have earned first
 *   slaveUnit:t     the separate part of a split vehicle (a launcher), which comes with it
 *   showOnlyWhenBought:b   the stock UI only shows it to players who own it (kept by the build,
 *                   packages/build reveal-hidden-vehicles.ts)
 *
 * Only what the files say is recorded; what it means for research is the rules layer's
 * (research/tech-tree.ts).
 */
import type { BlkBlock } from '@wto/blk';
import { boolField, numberField, stringField } from './blk-fields.ts';
import type { Dataset } from './dataset.ts';

const VEHICLE_ECONOMY = 'config/wpcost.blk';
const SHOP = 'config/shop.blk';

export interface CatalogueVehicle {
  readonly name: string;
  readonly country: string;
  readonly unitClass: string;
  readonly rank: number;
  /** wpcost.blk reqAir; absent when empty or missing. */
  readonly requires?: string;
  /** wpcost.blk reqExp; 0 when missing. */
  readonly researchPoints: number;
  readonly silverLions: number;
  readonly goldenEagles: number;
  readonly premiumPack: boolean;
  readonly gift: boolean;
  readonly event: boolean;
  readonly researchType?: string;
  /** Listed in config/shop.blk. */
  readonly inTechTree: boolean;
  /** shop.blk reqUnlock. */
  readonly requiredUnlock?: string;
  /** shop.blk slaveUnit, repeated. */
  readonly parts: readonly string[];
  /** shop.blk showOnlyWhenBought. */
  readonly onlyShownWhenOwned: boolean;
  /** shop.blk marketplaceItemdefId (vehicles traded as coupons on the market, implementation notes). */
  readonly marketplaceItemdefId?: number;
  /** wpcost.blk openCostGold (early GE buyout price for squadron vehicles, implementation notes). */
  readonly openCostGold: number;
  /** wpcost.blk minOpenCostGold (minimum GE buyout floor for squadron vehicles, implementation notes). */
  readonly minOpenCostGold: number;
}

export const vehicleCatalogue: Dataset<readonly CatalogueVehicle[]> = {
  id: 'vehicle-catalogue',
  version: 4,
  extract: (source) => {
    const shopEntries = new Map<string, BlkBlock>();
    for (const country of source.readBlk('char.vromfs.bin', SHOP).blocks) {
      for (const entry of entriesBelow(country)) if (!shopEntries.has(entry.name)) shopEntries.set(entry.name, entry);
    }
    return source.readBlk('char.vromfs.bin', VEHICLE_ECONOMY).blocks.map((vehicle) => catalogueVehicle(vehicle, shopEntries.get(vehicle.name)));
  },
};

function catalogueVehicle(vehicle: BlkBlock, shopEntry: BlkBlock | undefined): CatalogueVehicle {
  const requires = stringField(vehicle, 'reqAir');
  const researchType = stringField(vehicle, 'researchType');
  const requiredUnlock = stringField(shopEntry, 'reqUnlock');
  const marketplaceItemdefId = numberField(shopEntry, 'marketplaceItemdefId') ?? numberField(vehicle, 'marketplaceItemdefId');
  return {
    name: vehicle.name,
    country: stringField(vehicle, 'country') ?? '',
    unitClass: stringField(vehicle, 'unitClass') ?? '',
    rank: numberField(vehicle, 'rank') ?? 0,
    ...(requires ? { requires } : {}),
    researchPoints: numberField(vehicle, 'reqExp') ?? 0,
    silverLions: numberField(vehicle, 'value') ?? 0,
    goldenEagles: numberField(vehicle, 'costGold') ?? 0,
    premiumPack: boolField(vehicle, 'premPackAir') ?? false,
    gift: stringField(vehicle, 'gift') !== undefined,
    event: stringField(vehicle, 'event') !== undefined,
    ...(researchType ? { researchType } : {}),
    inTechTree: shopEntry !== undefined,
    ...(requiredUnlock ? { requiredUnlock } : {}),
    parts: shopEntry ? shopEntry.params.flatMap((param) => (param.name === 'slaveUnit' && param.value.type === 'string' && param.value.value ? [param.value.value] : [])) : [],
    onlyShownWhenOwned: boolField(shopEntry, 'showOnlyWhenBought') ?? false,
    ...(marketplaceItemdefId !== undefined ? { marketplaceItemdefId } : {}),
    openCostGold: numberField(vehicle, 'openCostGold') ?? 0,
    minOpenCostGold: numberField(vehicle, 'minOpenCostGold') ?? 0,
  };
}

/** Every block below a country: branches, columns, groups and vehicles (non-vehicles have no wpcost entry and are never looked up). */
function entriesBelow(block: BlkBlock): BlkBlock[] {
  return block.blocks.flatMap((child) => [child, ...entriesBelow(child)]);
}
