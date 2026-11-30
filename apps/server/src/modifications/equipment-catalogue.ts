/**
 * Lookup over the vehicle-equipment dataset (game-data/datasets/vehicle-equipment.ts), plus the
 * classifications the rules need.
 */
import type { ModificationFacts, VehicleEquipment, WeaponFacts } from '../game-data/datasets/vehicle-equipment.ts';

export class EquipmentCatalogue {
  readonly #byVehicle: ReadonlyMap<string, VehicleEquipment>;

  constructor(equipment: readonly VehicleEquipment[]) {
    this.#byVehicle = new Map(equipment.map((entry) => [
      entry.vehicle,
      {
        ...entry,
        modifications: [...entry.modifications].sort((a, b) => a.name.localeCompare(b.name)),
        weapons: [...entry.weapons].sort((a, b) => a.name.localeCompare(b.name)),
      },
    ]));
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

/** Bought by the piece (bombs, rockets): has a price and a maxCount, excluding custom-slot containers. */
export function isPaidWeapon(weapon: WeaponFacts): boolean {
  return !weapon.forCustomSlot && (weapon.silverLions > 0 || weapon.goldenEagles > 0) && weapon.maxCount > 0;
}

/**
 * Comes with the vehicle. The client lets a preset be chosen only when the player has some of
 * it (scripts weaponry/weaponryPresetsWnd.nut doItemAction: getItemAmount, which is
 * shop_is_weapon_purchased, the record's count), so a free preset needs a record too.
 */
export function isFreeWeapon(weapon: WeaponFacts): boolean {
  return weapon.silverLions === 0 && weapon.goldenEagles === 0;
}

/** Has to be researched before it can be bought (`reqExp > 0`, including tier-0 `allowPremDecals`). */
export function isResearchable(modification: ModificationFacts): boolean {
  return modification.researchPoints > 0;
}

/**
 * Counts towards opening the next tier: the client's isModificationInTree (scripts
 * weaponry/modsTree.nut) leaves out tier-0 (`allowPremDecals`), hidden, golden-eagle and
 * ammunition modifications.
 */
export function countsForTier(modification: ModificationFacts): boolean {
  return modification.tier >= 1 && isResearchable(modification) && modification.goldenEagles === 0 && !modification.ammunition;
}

/**
 * Zero-cost, unresearched modification (no Silver Lions, Golden Eagles, outright GE, or RP):
 * includes both ungated modifications on reserve/premium vehicles and prerequisite-gated free
 * modifications such as chaff belts (`countermeasures_launcher_chaff`) or premium gun upgrades.
 * Because `weaponsPurchase.nut` `canBuyItem` refuses zero-cost purchases, the server grants the
 * owned record automatically once all `requires` are owned.
 */
export function isFree(modification: ModificationFacts): boolean {
  return modification.silverLions === 0 && modification.goldenEagles === 0
    && modification.openGoldenEagles === 0 && modification.researchPoints === 0;
}

/** Bought in amounts (ammunition, expendables): maxCount above 1. */
export function isCounted(modification: ModificationFacts): boolean {
  return modification.maxCount > 1;
}
