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
 *. After a modification finished
 *                                 (investModePrev set) a new one is picked while some remain, so
 *                                 the stock prompt opens WeaponsModalHandler in researchMode
 *                                 (or reports isResearchLast with investMode "" when the vehicle
 *                                 has nothing left); with banked hangar/<vehicle>/excessExp and
 *                                 nothing just finished it stays empty for the player to choose.
 */
import type { BlkBlock } from '@wto/blk';
import type { VehicleEquipment } from '../game-data/datasets/vehicle-equipment.ts';
import { isAutoRefillWeaponsEnabled } from '../profile/profile-client-settings.ts';
import { ownedVehicles } from '../profile/profile-hangar.ts';
import { moduleResearchPoints, removeModuleResearch, setModuleStatus } from '../profile/profile-module-research.ts';
import {
  finishedModuleResearch,
  moduleResearchTarget,
  setModuleResearchTarget,
  setOpenTier,
  setVehicleExcessRp,
  vehicleExcessRp,
} from '../profile/profile-vehicle-state.ts';
import { stockAndRefillEquipment } from './ammo-refill.ts';
import { isResearchable, type EquipmentCatalogue } from './equipment-catalogue.ts';
import { isModuleResearched, ModuleStatus, vehicleModuleState, type VehicleModuleState } from './module-status.ts';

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
      } else {
        setModuleStatus(profile, vehicle, modification.name, status);
      }
    }
    syncVehicleInvestMode(profile, equipment, state);
  }
}

function syncVehicleInvestMode(profile: BlkBlock, equipment: VehicleEquipment, state: VehicleModuleState): void {
  const vehicle = equipment.vehicle;
  const target = moduleResearchTarget(profile, vehicle);
  if (target && state.statuses.get(target) === ModuleStatus.CAN_RESEARCH) return;

  const hasAnyUnresearched = equipment.modifications.some(
    (mod) => isResearchable(mod) && !isModuleResearched(profile, vehicle, mod),
  );
  if (!hasAnyUnresearched) {
    setModuleResearchTarget(profile, vehicle, '');
    setVehicleExcessRp(profile, vehicle, 0);
    return;
  }

  const nextMod = pickDefaultResearchableModule(equipment, state);
  const prevMod = finishedModuleResearch(profile, vehicle);
  const excess = vehicleExcessRp(profile, vehicle);
  if (prevMod !== '' || excess === 0) {
    setModuleResearchTarget(profile, vehicle, nextMod);
  } else {
    setModuleResearchTarget(profile, vehicle, '');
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
