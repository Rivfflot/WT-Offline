/**
 * Earning the unlocks vehicles depend on. The char server checks
 * these conditions and records the unlock; an unlock of type "aircraft" also gives the
 * vehicle of the same name.
 *
 *   char_unlocks           at least num of the listed unlocks are earned
 *   char_aircrafts_in_era  the player owns at least num vehicles of the country (if given)
 *                          whose class is listed, at rank era or above (exactly era with
 *                          rankExactly); premium and squadron vehicles only count with
 *                          premium:b=yes / clanUnits:b=yes
 *   char_player_era        the country has rank era open for the class
 * Other condition types, and modes with extra condition{} blocks (first battle, logins ...),
 * are left to the features they belong to and count as not met.
 *
 * Unlock classes: "tank", "ship", "boat", "helicopter", and "aircraft" for aircraft and
 * helicopters ("aircraft_only" is the aircraft alone). That "aircraft" includes helicopters
 * is inferred from the separate "aircraft_only" class.
 */
import type { BlkBlock } from '@wto/blk';
import { VEHICLE_UNLOCK_TYPE, type UnlockDefinition, type UnlockMode } from '../game-data/datasets/vehicle-unlocks.ts';
import { openRank } from '../profile/profile-eras.ts';
import { addOwnedVehicle } from '../profile/profile-hangar.ts';
import { addUnlock } from '../profile/profile-unlocks.ts';
import { isPremiumKind, type TechTree } from './tech-tree.ts';
import type { VehicleType } from './vehicle-types.ts';

const TYPES_OF_UNLOCK_CLASS: Readonly<Record<string, readonly VehicleType[]>> = {
  aircraft: ['Aircraft', 'Helicopter'],
  aircraft_only: ['Aircraft'],
  helicopter: ['Helicopter'],
  tank: ['Tank'],
  ship: ['Ship'],
  boat: ['Boat'],
};

export interface UnlockState {
  readonly earned: Set<string>;
  readonly owned: Set<string>;
}

/** Earn every unlock whose condition holds; returns whether anything changed. */
export function earnVehicleUnlocks(profile: BlkBlock, state: UnlockState, definitions: readonly UnlockDefinition[], techTree: TechTree): boolean {
  let changed = false;
  for (const definition of definitions) {
    if (state.earned.has(definition.id) || !definition.modes.some((mode) => modeHolds(mode, profile, state, techTree))) continue;
    addUnlock(profile, definition.id);
    state.earned.add(definition.id);
    if (definition.type === VEHICLE_UNLOCK_TYPE && techTree.vehicle(definition.id) && !state.owned.has(definition.id)) {
      addOwnedVehicle(profile, definition.id);
      state.owned.add(definition.id);
    }
    changed = true;
  }
  return changed;
}

function modeHolds(mode: UnlockMode, profile: BlkBlock, state: UnlockState, techTree: TechTree): boolean {
  if (mode.hasOtherConditions) return false;
  switch (mode.type) {
    case 'char_unlocks':
      return mode.unlocks.filter((unlock) => state.earned.has(unlock)).length >= (mode.num ?? mode.unlocks.length);
    case 'char_aircrafts_in_era':
      return ownedInEra(mode, state.owned, techTree) >= (mode.num ?? 1);
    case 'char_player_era':
      return mode.country !== undefined && mode.era !== undefined
        && typesOf(mode).some((type) => openRank(profile, mode.country!, type) >= mode.era!);
    default:
      return false;
  }
}

function ownedInEra(mode: UnlockMode, owned: ReadonlySet<string>, techTree: TechTree): number {
  const types = new Set(typesOf(mode));
  const era = mode.era ?? 1;
  let count = 0;
  for (const name of owned) {
    const vehicle = techTree.vehicle(name);
    if (!vehicle || !types.has(vehicle.type)) continue;
    if (mode.country !== undefined && vehicle.country !== mode.country) continue;
    if (mode.rankExactly ? vehicle.rank !== era : vehicle.rank < era) continue;
    if (!mode.premium && isPremiumKind(vehicle.kind)) continue;
    if (!mode.clanUnits && vehicle.kind === 'squadron') continue;
    count++;
  }
  return count;
}

function typesOf(mode: UnlockMode): VehicleType[] {
  return mode.unitClasses.flatMap((unitClass) => TYPES_OF_UNLOCK_CLASS[unitClass] ?? []);
}
