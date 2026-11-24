/**
 * Lookup over the vehicle-equipment dataset (game-data/datasets/vehicle-equipment.ts), plus the
 * classifications the rules need.
 */
import type { ModificationFacts, VehicleEquipment, WeaponFacts } from '../game-data/datasets/vehicle-equipment.ts';

export class EquipmentCatalogue {
  readonly #byVehicle: ReadonlyMap<string, VehicleEquipment>;

  constructor(equipment: readonly VehicleEquipment[]) {
    this.#byVehicle = new Map(equipment.map((entry) => [entry.vehicle, entry]));
  }

  vehicle(name: string): VehicleEquipment | undefined {
    return this.#byVehicle.get(name);
  }

  modification(vehicle: string, name: string): ModificationFacts | undefined {
    return this.#byVehicle.get(vehicle)?.modifications.find((modification) => modification.name === name);
  }

  weapon(vehicle: string, name: string): WeaponFacts | undefined {
    return this.#byVehicle.get(vehicle)?.weapons.find((weapon) => weapon.name === name);
  }
}

/** Bought by the piece (bombs, rockets): has a price and a maxCount. */
export function isPaidWeapon(weapon: WeaponFacts): boolean {
  return (weapon.silverLions > 0 || weapon.goldenEagles > 0) && weapon.maxCount > 0;
}

/**
 * Comes with the vehicle. The client lets a preset be chosen only when the player has some of
 * it (scripts weaponry/weaponryPresetsWnd.nut doItemAction: getItemAmount, which is
 * shop_is_weapon_purchased, the record's count), so a free preset needs a record too.
 */
export function isFreeWeapon(weapon: WeaponFacts): boolean {
  return weapon.silverLions === 0 && weapon.goldenEagles === 0;
}

/** Has to be researched before it can be bought (tier 1 and up, with research points). */
export function isResearchable(modification: ModificationFacts): boolean {
  return modification.tier >= 1 && modification.researchPoints > 0;
}

/**
 * Counts towards opening the next tier: the client's isModificationInTree (scripts
 * weaponry/modsTree.nut) leaves out hidden, golden-eagle and ammunition modifications.
 */
export function countsForTier(modification: ModificationFacts): boolean {
  return isResearchable(modification) && modification.goldenEagles === 0 && !modification.ammunition;
}

/**
 * Comes with the vehicle: no price, no outright price, no research points and nothing required
 * (most modifications of reserve and premium vehicles). The client counts such a modification as
 * owned without a record (scripts weaponry/initWeaponryTypes.nut MODIFICATION getAmount), but
 * whether it is mounted comes from the record alone (shopIsModificationEnabled).
 */
export function isFree(modification: ModificationFacts): boolean {
  return modification.silverLions === 0 && modification.goldenEagles === 0 && modification.openGoldenEagles === 0
    && modification.researchPoints === 0 && modification.requires.length === 0;
}

/** Bought in amounts (ammunition, expendables): maxCount above 1. */
export function isCounted(modification: ModificationFacts): boolean {
  return modification.maxCount > 1;
}
