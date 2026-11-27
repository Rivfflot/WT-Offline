/**
 * Initial full stocking and `autoRefillWeapons` Silver-Lion top-up for an owned vehicle's
 * modifications, ammunition belts/shells, expendables, and secondary weapon presets.
 *
 * Returns the total Silver Lions spent on refilling consumed ammunition, expendables, and
 * paid weapon presets during this call (`0` on initial free stocking or when `autoRefill`
 * is disabled).
 */
import type { BlkBlock } from '@wto/blk';
import type { ModificationFacts, VehicleEquipment, WeaponFacts } from '../game-data/datasets/vehicle-equipment.ts';
import { balanceOf, pay } from '../profile/profile-currency.ts';
import { modificationRecord, ownsModification, writeModificationRecord } from '../profile/profile-modifications.ts';
import { weaponRecord, writeWeaponRecord } from '../profile/profile-weapons.ts';
import { isCounted, isFree, isFreeWeapon, isPaidWeapon } from './equipment-catalogue.ts';
import { arePrerequisitesOwned } from './module-status.ts';

export interface EquipmentRefillResult {
  readonly silverLionsSpent: number;
}

export function stockAndRefillEquipment(
  profile: BlkBlock,
  equipment: VehicleEquipment,
  autoRefill: boolean,
): EquipmentRefillResult {
  const modifications = [...equipment.modifications].sort((a, b) => a.name.localeCompare(b.name));
  const weapons = [...equipment.weapons].sort((a, b) => a.name.localeCompare(b.name));
  grantUnlockedFreeModifications(profile, equipment.vehicle, modifications);
  grantUnlockedFreeWeapons(profile, equipment.vehicle, weapons);
  let silverLionsSpent = 0;
  for (const modification of modifications) {
    silverLionsSpent += stockOrRefillCountedModification(profile, equipment.vehicle, modification, autoRefill);
  }
  for (const weapon of weapons) {
    silverLionsSpent += stockOrRefillPaidWeapon(profile, equipment.vehicle, weapon, autoRefill);
  }
  return { silverLionsSpent };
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
): number {
  if (!isCounted(modification) || modification.goldenEagles > 0) return 0;
  if (!arePrerequisitesOwned(profile, vehicle, modification.requires)) return 0;
  const record = modificationRecord(profile, vehicle, modification.name);
  if (record === undefined) {
    writeModificationRecord(profile, vehicle, modification.name, {
      silverLionsSpent: 0,
      goldenEaglesSpent: 0,
      enabled: modification.defaultEnabled,
      count: modification.maxCount,
    });
    return 0;
  }
  if (!autoRefill || record.count >= modification.maxCount) return 0;
  const toBuy = affordableUnits(profile, modification.maxCount - record.count, modification.silverLions);
  if (toBuy <= 0) return 0;
  const cost = toBuy * modification.silverLions;
  if (cost > 0) pay(profile, { silverLions: cost, goldenEagles: 0 });
  writeModificationRecord(profile, vehicle, modification.name, {
    ...record,
    silverLionsSpent: record.silverLionsSpent + cost,
    count: record.count + toBuy,
  });
  return cost;
}

function stockOrRefillPaidWeapon(
  profile: BlkBlock,
  vehicle: string,
  weapon: WeaponFacts,
  autoRefill: boolean,
): number {
  if (!isPaidWeapon(weapon) || weapon.goldenEagles > 0) return 0;
  if (!arePrerequisitesOwned(profile, vehicle, weapon.requires)) return 0;
  const record = weaponRecord(profile, vehicle, weapon.name);
  if (record === undefined) {
    writeWeaponRecord(profile, vehicle, weapon.name, { silverLionsSpent: 0, goldenEaglesSpent: 0, count: weapon.maxCount });
    return 0;
  }
  if (!autoRefill || record.count >= weapon.maxCount) return 0;
  const toBuy = affordableUnits(profile, weapon.maxCount - record.count, weapon.silverLions);
  if (toBuy <= 0) return 0;
  const cost = toBuy * weapon.silverLions;
  if (cost > 0) pay(profile, { silverLions: cost, goldenEagles: 0 });
  writeWeaponRecord(profile, vehicle, weapon.name, {
    silverLionsSpent: record.silverLionsSpent + cost,
    goldenEaglesSpent: record.goldenEaglesSpent,
    count: record.count + toBuy,
  });
  return cost;
}

function affordableUnits(profile: BlkBlock, missing: number, unitSilverCost: number): number {
  if (missing <= 0) return 0;
  if (unitSilverCost <= 0) return missing;
  return Math.min(missing, Math.floor(balanceOf(profile).silverLions / unitSilverCost));
}
