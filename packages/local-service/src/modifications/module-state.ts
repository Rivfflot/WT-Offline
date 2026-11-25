/**
 * Bringing the modification state of a profile up to date, like research/research-state.ts does
 * for vehicles: whenever a profile is handed out or changed (profiles-setup.ts), for every owned
 * vehicle (sorted by name for deterministic auto-refill deduction):
 *   modifications & weapons       unlocked free items, initial full stock of newly unlocked
 *                                 ammunition / expendables / paid presets, and Silver-Lion
 *                                 top-ups when `autoRefillWeapons` is enabled (ammo-refill.ts)
 *   hangar/<vehicle>/tierNumber   the highest open tier
 *   modsResearch                  the status of every modification not owned yet; locked ones
 *                                 only keep an entry while they hold research points
 *   hangar/<vehicle>/investMode   cleared when that modification is no longer researchable
 */
import type { BlkBlock } from '@wto/blk';
import { isAutoRefillWeaponsEnabled } from '../profile/profile-client-settings.ts';
import { ownedVehicles } from '../profile/profile-hangar.ts';
import { moduleResearchPoints, removeModuleResearch, setModuleStatus } from '../profile/profile-module-research.ts';
import { moduleResearchTarget, setModuleResearchTarget, setOpenTier } from '../profile/profile-vehicle-state.ts';
import { stockAndRefillEquipment } from './ammo-refill.ts';
import type { EquipmentCatalogue } from './equipment-catalogue.ts';
import { ModuleStatus, vehicleModuleState } from './module-status.ts';

export function refreshModuleState(profile: BlkBlock, catalogue: EquipmentCatalogue): void {
  const autoRefill = isAutoRefillWeaponsEnabled(profile);
  const owned = [...ownedVehicles(profile)].sort((a, b) => a.localeCompare(b));
  for (const vehicle of owned) {
    const equipment = catalogue.vehicle(vehicle);
    if (!equipment) continue;
    stockAndRefillEquipment(profile, equipment, autoRefill);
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
