/**
 * Research actions. All are sent with char_send_blk (job type 13),
 * so the client applies each answer as a profile update and each answers the whole profile.
 *
 * cln_set_researchable (shop_set_researchable_unit, aces.exe 2.61.0.37 0x17a3e80):
 *   unit:t   the vehicle to research
 *   type:i   its vehicle type number
 * or, for a modification (shop_set_researchable_unit_module, 0x17a3e00; implementation notes):
 *   unit:t   the owned vehicle
 *   mod:t    the modification to research
 * cln_reset_researchable (shop_reset_researchable_unit, 0x17a3f00): the player closed the
 * "research finished" prompt without choosing.
 *   country:t, type:i
 * cln_convert_exp (shop_convert_free_exp_for_unit, 0x17a4ec0): free research points into a
 * vehicle, paid with golden eagles.
 *   unit:t, amount:i   research points
 * cln_move_exp_to_unit (scripts/unit/unitActions.nut flushExcessExpToUnit): put the branch's
 * banked excess research points (researchUnits/<country>/exp<Type>) into a vehicle.
 *   unit:t
 * cln_move_exp_to_module (flushExcessExpToModule): put a vehicle's banked excess research
 * points (hangar/<vehicle>/excessExp) into one of its modifications.
 *   unit:t, mod:t
 */
import type { AccountStore } from '../../accounts/account-store.ts';
import type { EquipmentCatalogue } from '../../modifications/equipment-catalogue.ts';
import { chooseModuleResearch, moveExcessExpToModule } from '../../modifications/module-research-target.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import { chooseResearchTarget, convertFreeResearchPoints, dismissFinishedResearch, moveExcessExpToUnit } from '../../research/research-progress.ts';
import type { ResearchRules } from '../../research/research-rules.ts';
import type { CharActionHandler } from '../char-action.ts';
import { intParam, stringParam } from './payload-params.ts';
import { ruleAction } from './rule-answer.ts';

export function setResearchable(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  rules: ResearchRules,
  equipment: EquipmentCatalogue,
): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const vehicle = stringParam(payload, 'unit');
    const modification = stringParam(payload, 'mod');
    if (vehicle !== undefined && modification !== undefined) return (profile) => chooseModuleResearch(profile, equipment, vehicle, modification);
    const type = intParam(payload, 'type');
    if (vehicle === undefined || type === undefined) return undefined;
    return (profile) => chooseResearchTarget(profile, rules, vehicle, type);
  });
}

export function resetResearchable(profiles: PlayerProfiles, accounts: AccountStore, rules: ResearchRules): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const country = stringParam(payload, 'country');
    const type = intParam(payload, 'type');
    if (country === undefined || type === undefined) return undefined;
    return (profile) => dismissFinishedResearch(profile, rules, country, type);
  });
}

export function convertExp(profiles: PlayerProfiles, accounts: AccountStore, rules: ResearchRules): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const vehicle = stringParam(payload, 'unit');
    const amount = intParam(payload, 'amount');
    if (vehicle === undefined || amount === undefined) return undefined;
    return (profile) => convertFreeResearchPoints(profile, rules, vehicle, amount);
  });
}

export function moveExpToUnitAction(profiles: PlayerProfiles, accounts: AccountStore, rules: ResearchRules): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const vehicle = stringParam(payload, 'unit');
    if (vehicle === undefined) return undefined;
    return (profile) => moveExcessExpToUnit(profile, rules, vehicle);
  });
}

export function moveExpToModuleAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  equipment: EquipmentCatalogue,
): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const vehicle = stringParam(payload, 'unit');
    const modification = stringParam(payload, 'mod');
    if (vehicle === undefined || modification === undefined) return undefined;
    return (profile) => moveExcessExpToModule(profile, equipment, vehicle, modification);
  });
}
