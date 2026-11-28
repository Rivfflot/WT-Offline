/**
 * Squadron vehicle (`researchType:t="clanVehicle"`) research and Golden-Eagle early purchase
 * rules (implementation notes; aces.exe 0xec0b70..0xec0c6f; scripts/unit/unitActions.nut).
 */
import type { BlkBlock } from '@wto/blk';
import { canAfford, pay, type Price } from '../profile/profile-currency.ts';
import { addOwnedVehicle } from '../profile/profile-hangar.ts';
import {
  availableSquadronRp,
  setSquadronResearchTarget,
  spendSquadronRp,
  squadronResearchOf,
} from '../profile/profile-clan.ts';
import { researchPointsOf, setResearchPoints } from '../profile/profile-vehicle-research.ts';
import { currentStatus } from './research-state.ts';
import type { ResearchRules } from './research-rules.ts';
import { ACCEPTED, refused, type RuleOutcome } from './rule-outcome.ts';
import type { TreeVehicle } from './tech-tree.ts';
import { VehicleStatus } from './vehicle-status.ts';

/**
 * Exact Golden-Eagle early purchase cost calculated by `clan_get_unit_open_cost_gold`
 * (aces.exe 0x177dee0 -> 0xec0b70..0xec0c6f).
 */
export function squadronUnitOpenCostGold(profile: BlkBlock, vehicle: TreeVehicle): number {
  if (vehicle.researchPoints <= 0 || vehicle.openCostGold <= 0) return 0;
  const curExp = Math.min(researchPointsOf(profile, vehicle.name), vehicle.researchPoints);
  const remainingExp = vehicle.researchPoints - curExp;
  const scaled = Math.floor((remainingExp * vehicle.openCostGold) / vehicle.researchPoints);
  return Math.max(vehicle.minOpenCostGold, scaled);
}

/** `cln_set_research_clan_unit`: select a squadron vehicle for research (and optionally auto-invest RP). */
export function chooseSquadronResearchTarget(
  profile: BlkBlock,
  rules: ResearchRules,
  unitName: string,
  autoFlush: boolean,
  clanActivityEarnedExp = 0,
): RuleOutcome {
  const vehicle = rules.techTree.vehicle(unitName);
  if (!vehicle || vehicle.kind !== 'squadron') return refused('BAD_PARAMS');
  if (currentStatus(profile, rules, unitName) !== VehicleStatus.CAN_RESEARCH) return refused('NOT_AVAILABLE');

  setSquadronResearchTarget(profile, vehicle.name);
  if (autoFlush) {
    investAvailableSquadronRp(profile, vehicle, clanActivityEarnedExp);
  }
  return ACCEPTED;
}

/** `cln_flush_clan_exp_to_unit`: invest available squadron RP into the currently selected squadron vehicle. */
export function flushSquadronExpToUnit(
  profile: BlkBlock,
  rules: ResearchRules,
  clanActivityEarnedExp = 0,
): RuleOutcome {
  const { researchUnitName } = squadronResearchOf(profile);
  if (!researchUnitName) return ACCEPTED;

  const vehicle = rules.techTree.vehicle(researchUnitName);
  if (!vehicle || vehicle.kind !== 'squadron') {
    setSquadronResearchTarget(profile, '');
    return ACCEPTED;
  }
  if (currentStatus(profile, rules, vehicle.name) !== VehicleStatus.CAN_RESEARCH) {
    setSquadronResearchTarget(profile, '');
    return ACCEPTED;
  }

  investAvailableSquadronRp(profile, vehicle, clanActivityEarnedExp);
  return ACCEPTED;
}

/** `cln_buy_not_researched_clans_unit`: buy an unresearched squadron vehicle directly with Golden Eagles. */
export function buyNotResearchedSquadronUnit(
  profile: BlkBlock,
  rules: ResearchRules,
  unitName: string,
  offered: Price,
): RuleOutcome {
  const vehicle = rules.techTree.vehicle(unitName);
  if (!vehicle || vehicle.kind !== 'squadron') return refused('BAD_PARAMS');
  if (currentStatus(profile, rules, unitName) !== VehicleStatus.CAN_RESEARCH) return refused('NOT_AVAILABLE');

  const expectedGold = squadronUnitOpenCostGold(profile, vehicle);
  if (expectedGold <= 0) return refused('NOT_AVAILABLE');
  if (offered.silverLions !== 0 || offered.goldenEagles !== expectedGold) return refused('PRICE_CHANGED');

  const price: Price = { silverLions: 0, goldenEagles: expectedGold };
  if (!canAfford(profile, price)) return refused('NOT_ENOUGH_MONEY');

  pay(profile, price);
  addOwnedVehicle(profile, vehicle.name);
  for (const part of vehicle.parts) addOwnedVehicle(profile, part);
  if (squadronResearchOf(profile).researchUnitName === vehicle.name) {
    setSquadronResearchTarget(profile, '');
  }
  return ACCEPTED;
}

function investAvailableSquadronRp(profile: BlkBlock, vehicle: TreeVehicle, clanActivityEarnedExp: number): void {
  const available = availableSquadronRp(profile, clanActivityEarnedExp);
  if (available <= 0) return;

  const curExp = researchPointsOf(profile, vehicle.name);
  const needed = Math.max(0, vehicle.researchPoints - curExp);
  const invest = Math.min(available, needed);
  if (invest <= 0) return;

  spendSquadronRp(profile, invest);
  setResearchPoints(profile, vehicle.name, curExp + invest);
  if (curExp + invest >= vehicle.researchPoints) {
    setSquadronResearchTarget(profile, '');
  }
}
