/**
 * Lookup over the vehicle-equipment dataset (game-data/datasets/vehicle-equipment.ts), plus the
 * classifications the rules need.
 */
import type { ModificationFacts, VehicleEquipment } from '../game-data/datasets/vehicle-equipment.ts';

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

/** Bought in amounts (ammunition, expendables): maxCount above 1. */
export function isCounted(modification: ModificationFacts): boolean {
  return modification.maxCount > 1;
}
