/**
 * Bringing the modification state of a profile up to date, like research/research-state.ts does
 * for vehicles: whenever a profile is handed out or changed (profiles-setup.ts), for every owned
 * vehicle
 *   modifications                 a record for every free modification (equipment-catalogue.ts
 *                                 isFree), so it comes mounted and can be switched off and on
 *   weapons                       a record for every free weapon preset (isFreeWeapon), so it
 *                                 can be chosen
 *   hangar/<vehicle>/tierNumber   the highest open tier
 *   modsResearch                  the status of every modification not owned yet; locked ones
 *                                 only keep an entry while they hold research points
 *   hangar/<vehicle>/investMode   cleared when that modification is no longer researchable
 */
import type { BlkBlock } from '@wto/blk';
import type { VehicleEquipment } from '../game-data/datasets/vehicle-equipment.ts';
import { ownedVehicles } from '../profile/profile-hangar.ts';
import { ownsModification, writeModificationRecord } from '../profile/profile-modifications.ts';
import { moduleResearchPoints, removeModuleResearch, setModuleStatus } from '../profile/profile-module-research.ts';
import { weaponRecord, writeWeaponRecord } from '../profile/profile-weapons.ts';
import { moduleResearchTarget, setModuleResearchTarget, setOpenTier } from '../profile/profile-vehicle-state.ts';
import { isFree, isFreeWeapon, type EquipmentCatalogue } from './equipment-catalogue.ts';
import { ModuleStatus, vehicleModuleState } from './module-status.ts';

export function refreshModuleState(profile: BlkBlock, catalogue: EquipmentCatalogue): void {
  for (const vehicle of ownedVehicles(profile)) {
    const equipment = catalogue.vehicle(vehicle);
    if (!equipment) continue;
    grantFreeEquipment(profile, equipment);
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

function grantFreeEquipment(profile: BlkBlock, equipment: VehicleEquipment): void {
  for (const modification of equipment.modifications) {
    if (!isFree(modification) || ownsModification(profile, equipment.vehicle, modification.name)) continue;
    writeModificationRecord(profile, equipment.vehicle, modification.name, { silverLionsSpent: 0, goldenEaglesSpent: 0, enabled: true, count: 1 });
  }
  for (const weapon of equipment.weapons) {
    if (!isFreeWeapon(weapon) || weaponRecord(profile, equipment.vehicle, weapon.name)) continue;
    writeWeaponRecord(profile, equipment.vehicle, weapon.name, { silverLionsSpent: 0, goldenEaglesSpent: 0, count: 1 });
  }
}
