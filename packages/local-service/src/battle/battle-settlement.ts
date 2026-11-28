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
import { serverTimeNow, serverTimeToUnixSeconds } from '../profile/server-time.ts';
import type { ResearchEfficiency } from '../research/research-efficiency.ts';
import type { ResearchRules } from '../research/research-rules.ts';
import { debriefingTable } from './battle-debriefing.ts';
import { economyDifficulty, type BattleEconomy } from './battle-economy.ts';
import type { BattleReport } from './battle-report.ts';
import { appendBattleResultLog, mergeEarnedRpItems } from './battle-result-log.ts';
import { computeBattleRewards, type VehicleRewards } from './battle-rewards.ts';
import { investBattleRp, type VehicleRp } from './battle-rp-investment.ts';
import { appendStreakLogs } from './battle-streak-log.ts';
import type { BattleStreaks } from './battle-streaks.ts';
import type { BattleSession } from './battle-session-store.ts';

/** Talisman modification name (scripts/airinfo.nut shopIsModificationEnabled(unit, "premExpMul")). */
const TALISMAN = 'premExpMul';

export interface BattleSettlementDeps {
  readonly research: ResearchRules;
  readonly efficiency: ResearchEfficiency;
  readonly equipment: EquipmentCatalogue;
  readonly crew: CrewSkillCatalogue;
  readonly economy: BattleEconomy;
  readonly streaks: BattleStreaks;
}

export function settleBattle(profile: BlkBlock, report: BattleReport, session: BattleSession, deps: BattleSettlementDeps): void {
  const difficulty = economyDifficulty(session.difficulty);
  const now = serverTimeNow();
  const rewards = computeBattleRewards(report, deps.economy, {
    difficulty,
    economicName: session.economicName,
    premiumAccount: remainingPremiumDays(profile, now) > 0,
    hasTalisman: (vehicle) => deps.economy.isPremiumVehicle(vehicle) || ownsModification(profile, vehicle, TALISMAN),
  });

  const streaks = deps.streaks.evaluate(report, session);
  const unlocks = {
    count: streaks.length,
    wp: streaks.reduce((sum, streak) => sum + streak.wp, 0),
    exp: streaks.reduce((sum, streak) => sum + streak.exp, 0),
  };
  applyNetSilverLions(profile, rewards.wpTotal + unlocks.wp);
  if (rewards.expFree > 0) addFreeResearchPoints(profile, rewards.expFree);
  const crewExpMul = deps.economy.data.crewExpMul[difficulty];
  for (const vehicle of rewards.vehicles) {
    const crew = crewForVehicleInCountry(profile, session.country, vehicle.vehicle);
    if (crew && vehicle.expTotal > 0) addEarnedSkillPoints(crew, vehicle.expTotal * crewExpMul);
  }
  const weaponRefillSl = refillOwnedEquipment(profile, deps.equipment);
  const research = investBattleRp(profile, rewards.vehicles.map(vehicleRpOf), {
    country: session.country,
    requiredClass: session.requiredClass,
    difficulty,
    nowUnixSec: serverTimeToUnixSeconds(now),
  }, deps);
  const debriefing = debriefingTable('wtoDebriefing', rewards, research, unlocks);
  appendStreakLogs(profile, session, streaks);
  appendBattleResultLog(profile, session, {
    country: session.country.startsWith('country_') ? session.country : `country_${session.country}`,
    rewards,
    unlocksWp: unlocks.wp,
    weaponRefillSl,
    usedSpares: report.usedSpares,
    rpItems: mergeEarnedRpItems(research.rpItems),
    researchUnits: research.units,
    debriefing,
  });
}

function vehicleRpOf(vehicle: VehicleRewards): VehicleRp {
  let noBonusExp = 0;
  let premAccExp = 0;
  let premModExp = 0;
  for (const amounts of vehicle.rows.values()) {
    noBonusExp += amounts.noBonusExp;
    premAccExp += amounts.premAccExp;
    premModExp += amounts.premModExp;
  }
  return { vehicle: vehicle.vehicle, noBonusExp, premAccExp, premModExp, skillBonusExp: vehicle.skillBonusExp, total: vehicle.expTotal };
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
