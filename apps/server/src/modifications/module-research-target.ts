/**
 * Choosing the modification a vehicle researches: cln_set_researchable
 * with unit:t and mod:t (script shop_set_researchable_unit_module). The modification has to be
 * researchable now; it goes into hangar/<vehicle>/investMode, and the client shows it as "in
 * research" from there. cln_move_exp_to_module (scripts/unit/unitActions.nut
 * flushExcessExpToModule, unit:t mod:t) puts the vehicle's banked excessExp into a modification.
 */
import type { BlkBlock } from '@wto/blk';
import { ownedVehicles } from '../profile/profile-hangar.ts';
import { moduleResearchPoints, setModuleResearchPoints } from '../profile/profile-module-research.ts';
import {
  setFinishedModuleResearch,
  setModuleResearchTarget,
  setVehicleExcessRp,
  vehicleExcessRp,
} from '../profile/profile-vehicle-state.ts';
import { ACCEPTED, refused, type RuleOutcome } from '../research/rule-outcome.ts';
import type { EquipmentCatalogue } from './equipment-catalogue.ts';
import { currentModuleStatus } from './module-state.ts';
import { ModuleStatus } from './module-status.ts';

export function chooseModuleResearch(
  profile: BlkBlock,
  catalogue: EquipmentCatalogue,
  vehicle: string,
  modification: string,
): RuleOutcome {
  if (modification === '') {
    if (!catalogue.vehicle(vehicle) || !ownedVehicles(profile).has(vehicle)) return refused('BAD_PARAMS');
    setModuleResearchTarget(profile, vehicle, '');
    setFinishedModuleResearch(profile, vehicle, '');
    return ACCEPTED;
  }
  if (!catalogue.modification(vehicle, modification)) return refused('BAD_PARAMS');
  if (currentModuleStatus(profile, catalogue, vehicle, modification) !== ModuleStatus.CAN_RESEARCH) {
    return refused('NOT_AVAILABLE');
  }
  setModuleResearchTarget(profile, vehicle, modification);
  setFinishedModuleResearch(profile, vehicle, '');
  return ACCEPTED;
}

export function moveExcessExpToModule(
  profile: BlkBlock,
  catalogue: EquipmentCatalogue,
  vehicle: string,
  modification: string,
): RuleOutcome {
  const modFacts = catalogue.modification(vehicle, modification);
  if (!modFacts || modFacts.researchPoints <= 0) return refused('BAD_PARAMS');
  if (currentModuleStatus(profile, catalogue, vehicle, modification) !== ModuleStatus.CAN_RESEARCH) {
    return refused('NOT_AVAILABLE');
  }
  const available = vehicleExcessRp(profile, vehicle);
  const before = moduleResearchPoints(profile, vehicle, modification);
  const moved = Math.min(available, Math.max(0, modFacts.researchPoints - before));
  if (moved <= 0) return ACCEPTED;
  const remaining = available - moved;
  setVehicleExcessRp(profile, vehicle, remaining);
  setModuleResearchPoints(profile, vehicle, modification, before + moved);
  if (before + moved >= modFacts.researchPoints) {
    setModuleResearchTarget(profile, vehicle, '');
    setFinishedModuleResearch(profile, vehicle, '');
  } else {
    setModuleResearchTarget(profile, vehicle, modification);
    setFinishedModuleResearch(profile, vehicle, '');
  }
  return ACCEPTED;
}
