/**
 * Post-battle settlement rules (`cln_wto_finish_battle`):
 * - Resolves battle win/loss (direct outcome when finished, weighted ticket + kill ratio on
 *   early leave).
 * - Applies offline multipliers (`tuning/battle.jsonc`) to Silver Lions, Free RP, Modification
 *   RP, and Vehicle RP, runs `autoRefillWeapons` equipment top-ups, and appends the full
 *   `EULT_SESSION_RESULT` battle mail log.
 */
import type { BlkBlock } from '@wto/blk';
import type { CrewSkillCatalogue } from '../crew/crew-skill-rules.ts';
import { stockAndRefillEquipment } from '../modifications/ammo-refill.ts';
import type { EquipmentCatalogue } from '../modifications/equipment-catalogue.ts';
import { isAutoRefillWeaponsEnabled } from '../profile/profile-client-settings.ts';
import { addSilverLions, balanceOf, pay } from '../profile/profile-currency.ts';
import { ownedVehicles } from '../profile/profile-hangar.ts';
import { addFreeResearchPoints } from '../profile/profile-research-points.ts';
import type { ResearchRules } from '../research/research-rules.ts';
import type { BattleReport } from './battle-report.ts';
import { appendBattleResultLog, mergeEarnedRpItems } from './battle-result-log.ts';
import { collectEarnedBattleRp } from './battle-rp-investment.ts';
import type { BattleSession } from './battle-session-store.ts';
import type { BattleTuning } from './battle-tuning.ts';

export type { BattleOutcomeKind, BattleReport, VehicleBattleStats } from './battle-report.ts';

export interface BattleSettlementDeps {
  readonly research: ResearchRules;
  readonly equipment: EquipmentCatalogue;
  readonly crew: CrewSkillCatalogue;
  readonly tuning: BattleTuning;
}

export function settleBattle(
  profile: BlkBlock,
  report: BattleReport,
  session: BattleSession,
  deps: BattleSettlementDeps,
): void {
  const win = resolveWin(report, deps.tuning);
  const slMul = deps.tuning.rewardMultiplierSilverLions;
  const rpMul = deps.tuning.rewardMultiplierResearchPoints;

  const earnedSilverLions = scaleNonNegative(report.wpTotal, slMul);
  const friendlyFirePenalty = report.wpTeamKills !== 0
    ? -scaleNonNegative(Math.abs(report.wpTeamKills), slMul)
    : 0;
  const baseTotalRp = Math.max(
    report.expTotal,
    report.vehicles.reduce((sum, vehicle) => sum + Math.max(0, vehicle.expTotal), 0),
  );
  const earnedTotalRp = scaleNonNegative(baseTotalRp, rpMul);
  const earnedFreeRp = scaleNonNegative(report.expFree > 0 ? report.expFree : baseTotalRp, rpMul);

  applyNetSilverLions(profile, earnedSilverLions + friendlyFirePenalty);
  if (earnedFreeRp > 0) addFreeResearchPoints(profile, earnedFreeRp);

  const weaponRefillSl = refillOwnedEquipment(profile, deps.equipment);
  const rpItems = collectEarnedBattleRp(profile, report, session, deps, rpMul, earnedTotalRp);
  const country = report.country.startsWith('country_') ? report.country : session.country;
  appendBattleResultLog(profile, session, {
    win,
    country,
    wpEarned: earnedSilverLions,
    xpEarned: earnedTotalRp,
    activity: clampActivity(report.activity),
    slMul,
    rpMul,
    weaponRefillSl,
    friendlyFirePenalty,
    report,
    rpItems: mergeEarnedRpItems(rpItems),
  });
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

function resolveWin(report: BattleReport, tuning: BattleTuning): boolean {
  if (report.outcome === 'win') return true;
  if (report.outcome === 'lose') return false;
  const isTeamB = report.localTeam === 2;
  const myTickets = Math.max(0, isTeamB ? report.teamBScore : report.teamAScore);
  const enemyTickets = Math.max(0, isTeamB ? report.teamAScore : report.teamBScore);
  const myKills = Math.max(0, isTeamB ? report.teamBKills : report.teamAKills);
  const enemyKills = Math.max(0, isTeamB ? report.teamAKills : report.teamBKills);
  const ticketShare = myTickets + enemyTickets > 0 ? myTickets / (myTickets + enemyTickets) : 0.5;
  const killShare = myKills + enemyKills > 0 ? myKills / (myKills + enemyKills) : 0.5;
  const totalWeight = tuning.earlyLeaveTicketWeight + tuning.earlyLeaveKillWeight;
  return (ticketShare * tuning.earlyLeaveTicketWeight + killShare * tuning.earlyLeaveKillWeight) / totalWeight >= 0.5;
}

function scaleNonNegative(base: number, multiplier: number): number {
  if (!Number.isFinite(base) || base <= 0) return 0;
  return Math.min(0x7fffffff, Math.max(0, Math.round(base * multiplier)));
}

function clampActivity(activity: number): number {
  if (!Number.isFinite(activity)) return 0;
  return Math.min(1, Math.max(0, activity));
}
