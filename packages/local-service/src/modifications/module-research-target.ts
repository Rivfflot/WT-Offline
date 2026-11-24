/**
 * Choosing the modification a vehicle researches: cln_set_researchable
 * with unit:t and mod:t (script shop_set_researchable_unit_module). The modification has to be
 * researchable now; it goes into hangar/<vehicle>/investMode, and the client shows it as "in
 * research" from there.
 */
import type { BlkBlock } from '@wto/blk';
import { setModuleResearchTarget } from '../profile/profile-vehicle-state.ts';
import { ACCEPTED, refused, type RuleOutcome } from '../research/rule-outcome.ts';
import type { EquipmentCatalogue } from './equipment-catalogue.ts';
import { currentModuleStatus } from './module-state.ts';
import { ModuleStatus } from './module-status.ts';

export function chooseModuleResearch(profile: BlkBlock, catalogue: EquipmentCatalogue, vehicle: string, modification: string): RuleOutcome {
  if (!catalogue.modification(vehicle, modification)) return refused('BAD_PARAMS');
  if (currentModuleStatus(profile, catalogue, vehicle, modification) !== ModuleStatus.CAN_RESEARCH) return refused('NOT_AVAILABLE');
  setModuleResearchTarget(profile, vehicle, modification);
  return ACCEPTED;
}
