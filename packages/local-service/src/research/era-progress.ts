/**
 * Opening ranks.
 *
 * rank.blk needBuyToOpenNextInEra gives, per country, how many vehicles of rank k a vehicle
 * type must own before rank k+1 opens: the name with the type first
 * ("needBuyToOpenNextInEraTank3"), then without it ("needBuyToOpenNextInEra3"); neither means
 * no requirement (scripts/unit/unitInfo.nut getUnitsNeedBuyToOpenNextInEra returns -1, which
 * leaves nothing to buy). Owned vehicles count whatever their kind, at exactly that rank, as
 * the stock tech tree counts them (scripts/shop/shop.nut updateBoughtVehiclesCount). Rank k+1
 * is open when every rank up to k has enough; rank I is always open.
 */
import type { BlkBlock } from '@wto/blk';
import type { EraRequirements } from '../game-data/datasets/rank-settings.ts';
import { openRanksUpTo } from '../profile/profile-eras.ts';
import type { TechTree } from './tech-tree.ts';
import type { VehicleType } from './vehicle-types.ts';

/** Open every rank the owned vehicles allow; ranks never close. Returns whether anything changed. */
export function openEarnedRanks(profile: BlkBlock, owned: ReadonlySet<string>, techTree: TechTree, requirements: EraRequirements): boolean {
  const ownedByRank = new Map<string, number>();
  for (const vehicle of techTree.all()) {
    if (!owned.has(vehicle.name)) continue;
    const key = rankKey(vehicle.country, vehicle.type, vehicle.rank);
    ownedByRank.set(key, (ownedByRank.get(key) ?? 0) + 1);
  }
  let changed = false;
  for (const { country, type, highestRank } of techTree.branches()) {
    let open = 1;
    while (open < highestRank && (ownedByRank.get(rankKey(country, type, open)) ?? 0) >= vehiclesNeeded(requirements, country, type, open)) open++;
    if (openRanksUpTo(profile, country, type, open)) changed = true;
  }
  return changed;
}

function vehiclesNeeded(requirements: EraRequirements, country: string, type: VehicleType, rank: number): number {
  const forCountry = requirements[country];
  return forCountry?.[`needBuyToOpenNextInEra${type}${rank}`] ?? forCountry?.[`needBuyToOpenNextInEra${rank}`] ?? 0;
}

function rankKey(country: string, type: VehicleType, rank: number): string {
  return `${country}/${type}/${rank}`;
}
