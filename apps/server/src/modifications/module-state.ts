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
 *   hangar/<vehicle>/investMode   cleared when that modification is no longer researchable.
 */
import type { BlkBlock } from '@wto/blk';
import type { VehicleEquipment } from '../game-data/datasets/vehicle-equipment.ts';
import { isAutoRefillWeaponsEnabled } from '../profile/profile-client-settings.ts';
import { ownedVehicles } from '../profile/profile-hangar.ts';
import { stockAndRefillEquipment } from './ammo-refill.ts';
import { isResearchable, type EquipmentCatalogue } from './equipment-catalogue.ts';
import { isModuleResearched, ModuleStatus, vehicleModuleState, type VehicleModuleState } from './module-status.ts';
import { ProfileEquipmentIndex } from './profile-equipment-index.ts';

export function refreshModuleState(profile: BlkBlock, catalogue: EquipmentCatalogue): void {
  const autoRefill = isAutoRefillWeaponsEnabled(profile);
  const owned = [...ownedVehicles(profile)].sort((a, b) => a.localeCompare(b));
  const index = new ProfileEquipmentIndex(profile);
  for (const vehicle of owned) {
    const equipment = catalogue.vehicle(vehicle);
    if (!equipment) continue;
    stockAndRefillEquipment(profile, equipment, autoRefill, index);
    const state = vehicleModuleState(profile, equipment, index);
    index.setOpenTier(vehicle, state.openTier);
    for (const modification of equipment.modifications) {
      const status = state.statuses.get(modification.name);
      if (status === undefined || (status === ModuleStatus.LOCKED && index.moduleResearchPoints(vehicle, modification.name) === 0)) {
        index.removeModuleResearch(vehicle, modification.name);
      } else {
        index.setModuleStatus(vehicle, modification.name, status);
      }
    }
    syncVehicleInvestMode(profile, equipment, state, index);
  }
  index.flush();
}

function syncVehicleInvestMode(
  profile: BlkBlock,
  equipment: VehicleEquipment,
  state: VehicleModuleState,
  index: ProfileEquipmentIndex,
): void {
  const vehicle = equipment.vehicle;
  const target = index.moduleResearchTarget(vehicle);
  if (target && state.statuses.get(target) === ModuleStatus.CAN_RESEARCH) return;

  const hasAnyUnresearched = equipment.modifications.some(
    (mod) => isResearchable(mod) && !isModuleResearched(profile, vehicle, mod, index),
  );
  if (!hasAnyUnresearched) {
    index.setModuleResearchTarget(vehicle, '');
    index.setVehicleExcessRp(vehicle, 0);
    return;
  }

  const nextMod = pickDefaultResearchableModule(equipment, state);
  const prevMod = index.finishedModuleResearch(vehicle);
  const excess = index.vehicleExcessRp(vehicle);
  if (prevMod !== '' || excess === 0) {
    index.setModuleResearchTarget(vehicle, nextMod);
  } else {
    index.setModuleResearchTarget(vehicle, '');
  }
}

export function pickDefaultResearchableModule(equipment: VehicleEquipment, state: VehicleModuleState): string {
  const ordered = [...equipment.modifications]
    .filter((mod) => isResearchable(mod) && state.statuses.get(mod.name) === ModuleStatus.CAN_RESEARCH)
    .sort((a, b) => (a.tier !== b.tier ? a.tier - b.tier : a.name.localeCompare(b.name)));
  return ordered[0]?.name ?? '';
}

export function currentModuleStatus(
  profile: BlkBlock,
  catalogue: EquipmentCatalogue,
  vehicle: string,
  modification: string,
): ModuleStatus | undefined {
  const equipment = catalogue.vehicle(vehicle);
  if (!equipment || !ownedVehicles(profile).has(vehicle)) return undefined;
  return vehicleModuleState(profile, equipment).statuses.get(modification);
}
