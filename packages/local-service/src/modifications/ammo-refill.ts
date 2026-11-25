/**
 * Initial full stocking and `autoRefillWeapons` Silver-Lion top-up for an owned vehicle's
 * modifications, ammunition belts/shells, expendables (`tank_medical_kit_expendable`), and
 * secondary weapon presets.
 *
 * Rules:
 * 1. Zero-cost modifications (`isFree`) whose `requires` are all owned cannot be bought by the
 *    client (`weaponsPurchase.nut` `canBuyItem` rejects zero cost) and receive `count = 1` in
 *    name + topological order, honoring `defaultEnabled` and non-bullet `exclusiveGroup` mutual
 *    exclusion.
 * 2. Free secondary weapon presets (`isFreeWeapon`, excluding `isWeaponForCustomSlot` containers)
 *    whose `requires` (direct + `sum_weapons` container inheritance) are all owned receive
 *    `count = 1` so `shop_is_weapon_purchased` allows selecting them.
 * 3. Silver-Lion counted modifications (`isCounted` with `goldenEagles === 0`, covering all
 *    12,800 shells, gun belts, and `tank_medical_kit_expendable`) and paid weapon presets
 *    (`isPaidWeapon` with `goldenEagles === 0`) whose `requires` are all owned:
 *    - When no profile record exists yet (`record === undefined`, i.e. newly acquired vehicle or
 *      newly unlocked prerequisite modification), receive their initial full load (`maxCount`)
 *      at no extra Silver-Lion charge (`itemInfo.nut` `getAllModsCost` skips `maxAmount > 1`).
 *    - When a record already exists with `count < maxCount` (consumed in battle) and hangar
 *      `autoRefillWeapons` is enabled, buy as many missing pieces with Silver Lions in
 *      deterministic name order as the player's balance affords.
 */
import type { BlkBlock } from '@wto/blk';
import type { ModificationFacts, VehicleEquipment, WeaponFacts } from '../game-data/datasets/vehicle-equipment.ts';
import { balanceOf, pay } from '../profile/profile-currency.ts';
import { modificationRecord, ownsModification, writeModificationRecord } from '../profile/profile-modifications.ts';
import { weaponRecord, writeWeaponRecord } from '../profile/profile-weapons.ts';
import { isCounted, isFree, isFreeWeapon, isPaidWeapon } from './equipment-catalogue.ts';
import { arePrerequisitesOwned } from './module-status.ts';

export function stockAndRefillEquipment(profile: BlkBlock, equipment: VehicleEquipment, autoRefill: boolean): void {
  const modifications = [...equipment.modifications].sort((a, b) => a.name.localeCompare(b.name));
  const weapons = [...equipment.weapons].sort((a, b) => a.name.localeCompare(b.name));
  grantUnlockedFreeModifications(profile, equipment.vehicle, modifications);
  grantUnlockedFreeWeapons(profile, equipment.vehicle, weapons);
  for (const modification of modifications) {
    stockOrRefillCountedModification(profile, equipment.vehicle, modification, autoRefill);
  }
  for (const weapon of weapons) {
    stockOrRefillPaidWeapon(profile, equipment.vehicle, weapon, autoRefill);
  }
}

function grantUnlockedFreeModifications(profile: BlkBlock, vehicle: string, modifications: readonly ModificationFacts[]): void {
  let progressed = false;
  do {
    progressed = false;
    for (const modification of modifications) {
      if (!isFree(modification) || ownsModification(profile, vehicle, modification.name)) continue;
      if (!arePrerequisitesOwned(profile, vehicle, modification.requires)) continue;
      const enabled = modification.defaultEnabled && !hasEnabledExclusivePeer(profile, vehicle, modifications, modification.exclusiveGroup);
      writeModificationRecord(profile, vehicle, modification.name, {
        silverLionsSpent: 0,
        goldenEaglesSpent: 0,
        enabled,
        count: Math.max(1, modification.maxCount),
      });
      progressed = true;
    }
  } while (progressed);
}

function hasEnabledExclusivePeer(
  profile: BlkBlock,
  vehicle: string,
  modifications: readonly ModificationFacts[],
  exclusiveGroup: string | undefined,
): boolean {
  if (!exclusiveGroup) return false;
  return modifications.some((peer) => peer.exclusiveGroup === exclusiveGroup && modificationRecord(profile, vehicle, peer.name)?.enabled === true);
}

function grantUnlockedFreeWeapons(profile: BlkBlock, vehicle: string, weapons: readonly WeaponFacts[]): void {
  for (const weapon of weapons) {
    if (!isFreeWeapon(weapon) || weaponRecord(profile, vehicle, weapon.name)) continue;
    if (!arePrerequisitesOwned(profile, vehicle, weapon.requires)) continue;
    writeWeaponRecord(profile, vehicle, weapon.name, { silverLionsSpent: 0, goldenEaglesSpent: 0, count: 1 });
  }
}

function stockOrRefillCountedModification(
  profile: BlkBlock,
  vehicle: string,
  modification: ModificationFacts,
  autoRefill: boolean,
): void {
  if (!isCounted(modification) || modification.goldenEagles > 0) return;
  if (!arePrerequisitesOwned(profile, vehicle, modification.requires)) return;
  const record = modificationRecord(profile, vehicle, modification.name);
  if (record === undefined) {
    writeModificationRecord(profile, vehicle, modification.name, {
      silverLionsSpent: 0,
      goldenEaglesSpent: 0,
      enabled: modification.defaultEnabled,
      count: modification.maxCount,
    });
    return;
  }
  if (!autoRefill || record.count >= modification.maxCount) return;
  const toBuy = affordableUnits(profile, modification.maxCount - record.count, modification.silverLions);
  if (toBuy <= 0) return;
  const cost = toBuy * modification.silverLions;
  if (cost > 0) pay(profile, { silverLions: cost, goldenEagles: 0 });
  writeModificationRecord(profile, vehicle, modification.name, {
    ...record,
    silverLionsSpent: record.silverLionsSpent + cost,
    count: record.count + toBuy,
  });
}

function stockOrRefillPaidWeapon(profile: BlkBlock, vehicle: string, weapon: WeaponFacts, autoRefill: boolean): void {
  if (!isPaidWeapon(weapon) || weapon.goldenEagles > 0) return;
  if (!arePrerequisitesOwned(profile, vehicle, weapon.requires)) return;
  const record = weaponRecord(profile, vehicle, weapon.name);
  if (record === undefined) {
    writeWeaponRecord(profile, vehicle, weapon.name, { silverLionsSpent: 0, goldenEaglesSpent: 0, count: weapon.maxCount });
    return;
  }
  if (!autoRefill || record.count >= weapon.maxCount) return;
  const toBuy = affordableUnits(profile, weapon.maxCount - record.count, weapon.silverLions);
  if (toBuy <= 0) return;
  const cost = toBuy * weapon.silverLions;
  if (cost > 0) pay(profile, { silverLions: cost, goldenEagles: 0 });
  writeWeaponRecord(profile, vehicle, weapon.name, {
    silverLionsSpent: record.silverLionsSpent + cost,
    goldenEaglesSpent: record.goldenEaglesSpent,
    count: record.count + toBuy,
  });
}

function affordableUnits(profile: BlkBlock, missing: number, unitSilverCost: number): number {
  if (missing <= 0) return 0;
  if (unitSilverCost <= 0) return missing;
  return Math.min(missing, Math.floor(balanceOf(profile).silverLions / unitSilverCost));
}
