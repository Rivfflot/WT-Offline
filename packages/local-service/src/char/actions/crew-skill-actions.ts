/**
 * Crew skill actions. All three are sent by native functions with job
 * type 1, a profile update, so each answers the whole profile. The crew is id:i (crews/c<id>).
 *
 * cln_upgrade_crew (shop_upgrade_crew, aces.exe 0x29aad0): <page>{ <skill>:i=levels to add } ... id:i
 * cln_purchase_skill_points (shop_purchase_skillpoints, 0x29e220): id:i pack:t
 * cln_specialize_crew (shop_specialize_crew, 0x29ad40): id:i aircraft:t
 */
import type { AccountStore } from '../../accounts/account-store.ts';
import { buySkillPoints, specializeCrew, upgradeCrewSkills, type SkillRaise } from '../../crew/crew-skill-rules.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { ResearchRules } from '../../research/research-rules.ts';
import type { CharActionHandler } from '../char-action.ts';
import { intParam, stringParam } from './payload-params.ts';
import { ruleAction } from './rule-answer.ts';

export function upgradeCrewAction(profiles: PlayerProfiles, accounts: AccountStore, rules: ResearchRules): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const crewId = intParam(payload, 'id');
    if (crewId === undefined) return undefined;
    const raises: SkillRaise[] = payload.blocks.flatMap((page) => page.params.flatMap((param) =>
      param.value.type === 'int' && param.value.value > 0 ? [{ page: page.name, skill: param.name, levels: param.value.value }] : []));
    return (profile) => upgradeCrewSkills(profile, rules.crew, crewId, raises);
  });
}

export function purchaseSkillPointsAction(profiles: PlayerProfiles, accounts: AccountStore, rules: ResearchRules): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const crewId = intParam(payload, 'id');
    const pack = stringParam(payload, 'pack');
    if (crewId === undefined || pack === undefined) return undefined;
    return (profile) => buySkillPoints(profile, rules.crew, crewId, pack);
  });
}

export function specializeCrewAction(profiles: PlayerProfiles, accounts: AccountStore, rules: ResearchRules): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const crewId = intParam(payload, 'id');
    const vehicle = stringParam(payload, 'aircraft');
    if (crewId === undefined || vehicle === undefined) return undefined;
    return (profile) => specializeCrew(profile, rules.crew, crewId, vehicle);
  });
}
