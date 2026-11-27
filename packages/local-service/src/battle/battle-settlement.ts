/**
 * Post-battle settlement (`cln_wto_finish_battle`): prices the reported battle (battle-rewards.ts),
 * pays Silver Lions and free Research Points, invests the vehicles' Research Points, credits crew
 * skill points, refills equipment when the player has it enabled, and appends the
 * `EULT_SESSION_RESULT` log that carries the debriefing table back to the client.
 */
import type { BlkBlock } from '@wto/blk';
import type { CrewSkillCatalogue } from '../crew/crew-skill-rules.ts';
import { stockAndRefillEquipment } from '../modifications/ammo-refill.ts';
import type { EquipmentCatalogue } from '../modifications/equipment-catalogue.ts';
import { isAutoRefillWeaponsEnabled } from '../profile/profile-client-settings.ts';
import { addEarnedSkillPoints } from '../profile/profile-crew-skills.ts';
import { crewForVehicleInCountry } from '../profile/profile-crews.ts';
import { addSilverLions, balanceOf, pay } from '../profile/profile-currency.ts';
import { remainingPremiumDays } from '../profile/profile-entitlements.ts';
import { ownedVehicles } from '../profile/profile-hangar.ts';
import { ownsModification } from '../profile/profile-modifications.ts';
import { addFreeResearchPoints } from '../profile/profile-research-points.ts';
import { serverTimeNow } from '../profile/server-time.ts';
import type { ResearchRules } from '../research/research-rules.ts';
import { debriefingTable, type BranchInvestment, type ModuleInvestment } from './battle-debriefing.ts';
import { economyDifficulty, type BattleEconomy } from './battle-economy.ts';
import type { BattleReport } from './battle-report.ts';
import { appendBattleResultLog, mergeEarnedRpItems, type EarnedRpItem } from './battle-result-log.ts';
import { computeBattleRewards } from './battle-rewards.ts';
import { collectEarnedBattleRp } from './battle-rp-investment.ts';
import type { BattleSession } from './battle-session-store.ts';

/** Talisman modification name (scripts/airinfo.nut shopIsModificationEnabled(unit, "premExpMul")). */
const TALISMAN = 'premExpMul';

export interface BattleSettlementDeps {
  readonly research: ResearchRules;
  readonly equipment: EquipmentCatalogue;
  readonly crew: CrewSkillCatalogue;
  readonly economy: BattleEconomy;
}

export function settleBattle(profile: BlkBlock, report: BattleReport, session: BattleSession, deps: BattleSettlementDeps): void {
  const difficulty = economyDifficulty(session.difficulty);
  const rewards = computeBattleRewards(report, deps.economy, {
    difficulty,
    economicName: session.economicName,
    premiumAccount: remainingPremiumDays(profile, serverTimeNow()) > 0,
    hasTalisman: (vehicle) => deps.economy.isPremiumVehicle(vehicle) || ownsModification(profile, vehicle, TALISMAN),
  });

  applyNetSilverLions(profile, rewards.wpTotal);
  if (rewards.expFree > 0) addFreeResearchPoints(profile, rewards.expFree);
  const crewExpMul = deps.economy.data.crewExpMul[difficulty];
  for (const vehicle of rewards.vehicles) {
    const crew = crewForVehicleInCountry(profile, session.country, vehicle.vehicle);
    if (crew && vehicle.expTotal > 0) addEarnedSkillPoints(crew, vehicle.expTotal * crewExpMul);
  }
  const weaponRefillSl = refillOwnedEquipment(profile, deps.equipment);
  const rpItems = collectEarnedBattleRp(
    profile,
    rewards.vehicles.map((vehicle) => ({ vehicle: vehicle.vehicle, rp: vehicle.expTotal })),
    session,
    deps,
  );
  const debriefing = debriefingTable('wtoDebriefing', rewards, investmentsOf(rpItems, deps.research));
  appendBattleResultLog(profile, session, {
    country: session.country.startsWith('country_') ? session.country : `country_${session.country}`,
    rewards,
    weaponRefillSl,
    usedSpares: report.usedSpares,
    rpItems: mergeEarnedRpItems(rpItems),
    debriefing,
  });
}

function investmentsOf(items: readonly EarnedRpItem[], research: ResearchRules): { modules: ModuleInvestment[]; branches: BranchInvestment[] } {
  const modules: ModuleInvestment[] = [];
  const branches: BranchInvestment[] = [];
  for (const item of items) {
    if (item.rp <= 0) continue;
    if (item.modification) {
      modules.push({ vehicle: item.unit, module: item.modification, rp: item.rp });
      continue;
    }
    const type = research.techTree.vehicle(item.unit)?.type;
    if (type) branches.push({ type, unit: item.unit, rp: item.rp });
  }
  return { modules, branches };
}

function applyNetSilverLions(profile: BlkBlock, netDelta: number): void {
  if (netDelta > 0) {
    addSilverLions(profile, netDelta);
  } else if (netDelta < 0) {
    const deduction = Math.min(balanceOf(profile).silverLions, -netDelta);
    if (deduction > 0) pay(profile, { silverLions: deduction, goldenEagles: 0 });
  }
}

function refillOwnedEquipment(profile: BlkBlock, catalogue: EquipmentCatalogue): number {
  if (!isAutoRefillWeaponsEnabled(profile)) return 0;
  const owned = [...ownedVehicles(profile)].sort((a, b) => a.localeCompare(b));
  let totalSpent = 0;
  for (const vehicle of owned) {
    const eq = catalogue.vehicle(vehicle);
    if (eq) totalSpent += stockAndRefillEquipment(profile, eq, true).silverLionsSpent;
  }
  return totalSpent;
}
