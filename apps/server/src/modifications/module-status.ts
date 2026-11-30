/**
 * The status of each modification of an owned vehicle. The client
 * works out "owned" and "mounted" from the modifications records and "in research" from
 * `investMode` itself; the server supplies the rest through `modsResearch`.
 */
import type { BlkBlock } from '@wto/blk';
import type { ModificationFacts, VehicleEquipment } from '../game-data/datasets/vehicle-equipment.ts';
import { ownsModification } from '../profile/profile-modifications.ts';
import { moduleResearchPoints } from '../profile/profile-module-research.ts';
import { countsForTier, isResearchable } from './equipment-catalogue.ts';
import type { ProfileEquipmentIndex } from './profile-equipment-index.ts';

/** shopItemConsts ES_ITEM_STATUS_*; the same values as the vehicle statuses. */
export const ModuleStatus = {
  LOCKED: 1,
  CAN_RESEARCH: 2,
  CAN_BUY: 8,
} as const;

export type ModuleStatus = (typeof ModuleStatus)[keyof typeof ModuleStatus];

export interface VehicleModuleState {
  /** The highest open tier (hangar tierNumber). */
  readonly openTier: number;
  /** Status of every modification the player does not own. */
  readonly statuses: ReadonlyMap<string, ModuleStatus>;
}

export function vehicleModuleState(
  profile: BlkBlock,
  equipment: VehicleEquipment,
  index?: ProfileEquipmentIndex,
): VehicleModuleState {
  const openTier = openTierOf(profile, equipment, index);
  const statuses = new Map<string, ModuleStatus>();
  for (const modification of equipment.modifications) {
    if (isOwned(profile, equipment.vehicle, modification.name, index)) continue;
    statuses.set(modification.name, statusOf(profile, equipment.vehicle, modification, openTier, index));
  }
  return { openTier, statuses };
}

export function isModuleResearched(
  profile: BlkBlock,
  vehicle: string,
  modification: ModificationFacts,
  index?: ProfileEquipmentIndex,
): boolean {
  return isOwned(profile, vehicle, modification.name, index)
    || researchPointsOf(profile, vehicle, modification.name, index) >= modification.researchPoints;
}

export function arePrerequisitesOwned(
  profile: BlkBlock,
  vehicle: string,
  requires: readonly string[],
  index?: ProfileEquipmentIndex,
): boolean {
  return requires.every((required) => isOwned(profile, vehicle, required, index));
}

function isOwned(profile: BlkBlock, vehicle: string, modification: string, index?: ProfileEquipmentIndex): boolean {
  return index ? index.ownsModification(vehicle, modification) : ownsModification(profile, vehicle, modification);
}

function researchPointsOf(profile: BlkBlock, vehicle: string, modification: string, index?: ProfileEquipmentIndex): number {
  return index ? index.moduleResearchPoints(vehicle, modification) : moduleResearchPoints(profile, vehicle, modification);
}

function openTierOf(profile: BlkBlock, equipment: VehicleEquipment, index?: ProfileEquipmentIndex): number {
  let tier = 1;
  while (tier <= equipment.tierRequirements.length) {
    const needed = equipment.tierRequirements[tier - 1] ?? 0;
    const tierModifications = equipment.modifications.filter((modification) => modification.tier === tier && countsForTier(modification));
    if (tierModifications.length === 0) break;
    const researched = tierModifications.filter((modification) => isModuleResearched(profile, equipment.vehicle, modification, index)).length;
    if (researched < needed) break;
    tier++;
  }
  return tier;
}

function statusOf(
  profile: BlkBlock,
  vehicle: string,
  modification: ModificationFacts,
  openTier: number,
  index?: ProfileEquipmentIndex,
): ModuleStatus {
  if (isResearchable(modification)) {
    if (modification.tier > openTier) return ModuleStatus.LOCKED;
    return isModuleResearched(profile, vehicle, modification, index) ? ModuleStatus.CAN_BUY : ModuleStatus.CAN_RESEARCH;
  }
  return arePrerequisitesOwned(profile, vehicle, modification.requires, index) ? ModuleStatus.CAN_BUY : ModuleStatus.LOCKED;
}
