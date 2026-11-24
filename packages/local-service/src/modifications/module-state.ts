/**
 * Bringing the modification state of a profile up to date, like research/research-state.ts does
 * for vehicles: whenever a profile is handed out or changed (profiles-setup.ts), for every owned
 * vehicle
 *   hangar/<vehicle>/tierNumber   the highest open tier
 *   modsResearch                  the status of every modification not owned yet; locked ones
 *                                 only keep an entry while they hold research points
 *   hangar/<vehicle>/investMode   cleared when that modification is no longer researchable
 */
import type { BlkBlock } from '@wto/blk';
import { ownedVehicles } from '../profile/profile-hangar.ts';
import { moduleResearchPoints, removeModuleResearch, setModuleStatus } from '../profile/profile-module-research.ts';
import { moduleResearchTarget, setModuleResearchTarget, setOpenTier } from '../profile/profile-vehicle-state.ts';
import type { EquipmentCatalogue } from './equipment-catalogue.ts';
import { ModuleStatus, vehicleModuleState } from './module-status.ts';

export function refreshModuleState(profile: BlkBlock, catalogue: EquipmentCatalogue): void {
  for (const vehicle of ownedVehicles(profile)) {
    const equipment = catalogue.vehicle(vehicle);
    if (!equipment) continue;
    const state = vehicleModuleState(profile, equipment);
    setOpenTier(profile, vehicle, state.openTier);
    for (const modification of equipment.modifications) {
      const status = state.statuses.get(modification.name);
      if (status === undefined || (status === ModuleStatus.LOCKED && moduleResearchPoints(profile, vehicle, modification.name) === 0)) {
        removeModuleResearch(profile, vehicle, modification.name);
      }
      else setModuleStatus(profile, vehicle, modification.name, status);
    }
    const target = moduleResearchTarget(profile, vehicle);
    if (target && state.statuses.get(target) !== ModuleStatus.CAN_RESEARCH) setModuleResearchTarget(profile, vehicle, '');
  }
}

/** The status of one modification the player does not own; undefined when owned, unknown or the vehicle is not owned. */
export function currentModuleStatus(profile: BlkBlock, catalogue: EquipmentCatalogue, vehicle: string, modification: string): ModuleStatus | undefined {
  const equipment = catalogue.vehicle(vehicle);
  if (!equipment || !ownedVehicles(profile).has(vehicle)) return undefined;
  return vehicleModuleState(profile, equipment).statuses.get(modification);
}
