/**
 * Vehicle damage, automatic repair and premium expense compensation of a settled battle. Online
 * the server does this; the client shows the result in the battle log (userlogviewdata.nut:
 * aircrafts{<vehicle>:r=hp} below 1 lists it as damaged, container.aircraftsRepaired{aname<i>
 * cost<i>} the automatic repair (a negative cost: not enough Silver Lions), autoRepairWasOn,
 * container.wpExpensesCompensation) and in the hangar (repair cost and time from hp).
 *
 * Rules (official "Following the Roadmap: Sons of Attila", 2023-09-19, Changes to Silver Lion
 * mechanics; "Compensation of Battle Expenses, Free Backups and More", 2023-07-25):
 * - A destroyed vehicle costs a per-minute share of its lifetime (repairCostPerMin<Mode>), at most
 *   the full repair cost of the stat card. Whole minutes started (inferred: "calculated per
 *   minute").
 * - Leaving a vehicle by yourself costs the full repair cost, however long it lived. A life that
 *   ended without the vehicle being destroyed before the battle ended, or in a battle the player
 *   left, counts as that (inferred). A vehicle still alive at the end costs nothing (inferred).
 * - Destroyed by an ally (the HUD kill log names a teammate as the killer): no repair cost.
 * - Several lives of one vehicle add up, at most the full cost (offline design).
 * - The cost becomes damage: hp = 1 - cost / full cost, so that the client's own repair cost
 *   (1 - hp) x full cost (repair/repair-rules.ts) is that cost.
 * - One available free repair covers the vehicle's new damage at settlement. Consuming it
 *   once per damaged vehicle per battle, regardless of the paid auto-repair setting, is inferred.
 *   Reserve vehicles have no repair cost, so they never need to spend an allowance.
 * - "Automatically repair all vehicles after the battle" (autoRepairAircrafts, on by default,
 *   aces.exe 0x90b6a0) repairs the vehicles damaged in the battle when the Silver Lions suffice.
 * - Premium account insurance: with automatic repair and automatic ammunition purchase on, when
 *   the repair and ammunition expenses exceed what the battle earned (friendly fire penalties
 *   not counted), the difference is paid back.
 */
import type { BlkBlock } from '@wto/blk';
import type { RepairMode } from '../game-data/datasets/vehicle-repair.ts';
import { canAfford, pay } from '../profile/profile-currency.ts';
import { clearVehicleDamage, setVehicleDamage, vehicleCondition } from '../profile/profile-vehicle-condition.ts';
import { consumeFreeRepair } from '../profile/profile-vehicle-state.ts';
import type { ServerTime } from '../profile/server-time.ts';
import { gameModeIndexOf, type RepairRules } from '../repair/repair-rules.ts';
import type { BattleReport } from './battle-report.ts';

/** Seconds between a death and its kill log entry that still match (both come from the same frame in practice). */
const KILL_LOG_TOLERANCE_SEC = 2;
/** A life ending this close to the battle's end ended with the battle. */
const BATTLE_END_TOLERANCE_SEC = 1;

export interface VehicleDamage {
  readonly vehicle: string;
  /** Condition after the battle and any free repair, before a paid repair. */
  readonly hp: number;
}

export interface AutoRepair {
  readonly vehicle: string;
  /** Paid; negative when the player could not pay it and the vehicle stays damaged. */
  readonly cost: number;
}

/** Damages the vehicles of the battle; returns each vehicle's condition after it. */
export function damageBattleVehicles(
  profile: BlkBlock,
  report: BattleReport,
  mode: RepairMode,
  rules: RepairRules,
  now: ServerTime,
): VehicleDamage[] {
  const costs = new Map<string, number>();
  for (const life of report.lives) {
    costs.set(life.unit, (costs.get(life.unit) ?? 0) + lifeCost(profile, report, life, mode, rules));
  }
  const damages: VehicleDamage[] = [];
  for (const [vehicle, cost] of costs) {
    const full = rules.fullCost(profile, vehicle, mode);
    const before = vehicleCondition(profile, vehicle)?.hp ?? 1;
    const hp = full > 0 ? Math.max(0, before - Math.min(full, cost) / full) : before;
    if (hp < before) {
      if (consumeFreeRepair(profile, vehicle, rules.vehicle(vehicle)?.freeRepairs ?? 0)) {
        clearVehicleDamage(profile, vehicle);
        damages.push({ vehicle, hp: 1 });
        continue;
      }
      setVehicleDamage(profile, vehicle, hp, gameModeIndexOf(mode), now);
    }
    damages.push({ vehicle, hp });
  }
  return damages;
}

function lifeCost(profile: BlkBlock, report: BattleReport, life: BattleReport['lives'][number], mode: RepairMode, rules: RepairRules): number {
  const full = rules.fullCost(profile, life.unit, mode);
  if (full <= 0) return 0;
  if (!life.died) {
    const endedWithBattle = report.outcome !== 'running' && life.end >= report.sessionEnd - BATTLE_END_TOLERANCE_SEC;
    return endedWithBattle ? 0 : full;
  }
  if (killedByAlly(report, life.end)) return 0;
  const minutes = Math.max(1, Math.ceil((life.end - life.start) / 60));
  return Math.min(full, Math.round(rules.costPerMinute(profile, life.unit, mode) * minutes));
}

function killedByAlly(report: BattleReport, time: number): boolean {
  return report.feed.some((kill) =>
    kill.victim === report.localPlayerId
    && kill.killer >= 0 && kill.killer !== report.localPlayerId
    && kill.killerTeam === report.localTeam
    && Math.abs(kill.time - time) <= KILL_LOG_TOLERANCE_SEC);
}

/** Pays the repair of each damaged vehicle of the battle the player can afford, in name order. */
export function autoRepairVehicles(profile: BlkBlock, damages: readonly VehicleDamage[], rules: RepairRules): AutoRepair[] {
  const repairs: AutoRepair[] = [];
  for (const { vehicle } of [...damages].sort((a, b) => a.vehicle.localeCompare(b.vehicle))) {
    const cost = rules.currentCost(profile, vehicle);
    if (cost <= 0) continue;
    const price = { silverLions: cost, goldenEagles: 0 };
    if (canAfford(profile, price)) {
      pay(profile, price);
      clearVehicleDamage(profile, vehicle);
      repairs.push({ vehicle, cost });
    } else {
      repairs.push({ vehicle, cost: -cost });
    }
  }
  return repairs;
}

/** The premium account's compensation of the battle's expenses. */
export function expensesCompensation(earnedWithoutPenalties: number, expenses: number): number {
  return Math.max(0, Math.round(expenses - Math.max(0, earnedWithoutPenalties)));
}
