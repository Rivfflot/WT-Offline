/**
 * Dataset: the reserve vehicles, the free rank-I vehicles of each country and branch.
 *
 * The client decides what counts as a reserve vehicle with the native script function
 * is_default_aircraft (aces.exe 2.61.0.37 0x17a5d50 -> 0x9640c0). It looks the vehicle up in
 * char.vromfs.bin config/wpcost.blk and reads repairCostArcade, repairCostHistorical and
 * repairCostSimulation: a vehicle is a reserve vehicle unless one of them is above 0 (a
 * missing value counts as 0). The stock UI then only offers reserve vehicles that are also in
 * the tech tree (scripts/slotbar/slotbarStateData.nut checkReserveUnit: isVisibleInShop), so
 * only vehicles listed in config/shop.blk are taken; the shop also gives each one's country.
 *
 * 2.61.0.37: 56 vehicles; every country except Israel has reserve aircraft and ground
 * vehicles, and all but China and Sweden have reserve boats and ships. No helicopter is a
 * reserve vehicle.
 */
import type { BlkBlock } from '@wto/blk';
import type { Dataset } from './dataset.ts';
import { numberField } from './blk-fields.ts';

const VEHICLE_ECONOMY = 'config/wpcost.blk';
const SHOP = 'config/shop.blk';
const REPAIR_COSTS = ['repairCostArcade', 'repairCostHistorical', 'repairCostSimulation'] as const;

export interface ReserveVehicle {
  readonly name: string;
  readonly country: string;
}

export const reserveVehicles: Dataset<readonly ReserveVehicle[]> = {
  id: 'reserve-vehicles',
  version: 1,
  extract: (source) => {
    const economy = new Map(source.readBlk('char.vromfs.bin', VEHICLE_ECONOMY).blocks.map((vehicle) => [vehicle.name, vehicle]));
    const result: ReserveVehicle[] = [];
    for (const country of source.readBlk('char.vromfs.bin', SHOP).blocks) {
      for (const name of vehiclesInTree(country)) {
        const vehicle = economy.get(name);
        if (vehicle && isReserve(vehicle) && !result.some((known) => known.name === name)) result.push({ name, country: country.name });
      }
    }
    return result;
  },
};

function isReserve(vehicle: BlkBlock): boolean {
  return REPAIR_COSTS.every((cost) => (numberField(vehicle, cost) ?? 0) <= 0);
}

/**
 * Every block name below a country's tech tree: country -> branch -> column -> vehicle, with
 * grouped vehicles one level deeper. Names that are not vehicles (columns, groups) are
 * dropped by the caller, which only keeps names that have an economy entry.
 */
function vehiclesInTree(country: BlkBlock): string[] {
  const names: string[] = [];
  const walk = (block: BlkBlock): void => {
    for (const child of block.blocks) {
      names.push(child.name);
      walk(child);
    }
  };
  for (const branch of country.blocks) walk(branch);
  return names;
}
