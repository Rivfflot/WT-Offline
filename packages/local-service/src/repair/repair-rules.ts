/**
 * Vehicle repair costs, computed as the client computes them so that what the player is charged
 * is what the hangar shows (game data: game-data/datasets/vehicle-repair.ts).
 *
 * - Full repair cost (wp_get_repair_cost_by_mode, aces.exe 2.61.0.37 0x10517b0): the price
 *   table's aircrafts/<vehicle>/repair/<mode>/cost (repairCost<Mode>) x (1 + the repair cost
 *   coefficients of the modifications the player has, 0x964900), truncated. The stat card shows it
 *   x avgRepairMul (warpoints.blk, 1.0).
 * - Current repair cost of a damaged vehicle (wp_get_repair_cost -> getAircraftRepairCost
 *   0x90e0b0): max(1, (1 - hp) x full cost in the mode it was damaged in (lastGameMode)); 0 when
 *   intact or when the full cost is 0 (reserve vehicles). The client would also cap the full cost
 *   at repairCostPerMin x a play time of its own (feature repairCostUsesPlayTime, a per-vehicle
 *   table at EconomicState+0xe838 whose source was not found; the local service never fills it),
 *   so the battle settlement puts the lifetime rule into hp instead (battle/battle-repair.ts).
 */
import type { BlkBlock } from '@wto/blk';
import { REPAIR_MODES, type RepairMode, type VehicleRepair } from '../game-data/datasets/vehicle-repair.ts';
import { ownsModification } from '../profile/profile-modifications.ts';
import { vehicleCondition } from '../profile/profile-vehicle-condition.ts';

/** lastGameMode / the client's EGD index: 1 arcade, 2 historical, 3 simulation. */
export function repairModeOf(lastGameMode: number): RepairMode {
  return REPAIR_MODES[lastGameMode - 1] ?? 'Arcade';
}

export function gameModeIndexOf(mode: RepairMode): number {
  return REPAIR_MODES.indexOf(mode) + 1;
}

export class RepairRules {
  readonly #vehicles: ReadonlyMap<string, VehicleRepair>;

  constructor(data: readonly VehicleRepair[]) {
    this.#vehicles = new Map(data.map((vehicle) => [vehicle.name, vehicle]));
  }

  /** The vehicle's repair data; undefined for vehicles that repair for free. */
  vehicle(name: string): VehicleRepair | undefined {
    return this.#vehicles.get(name);
  }

  fullCost(profile: BlkBlock, vehicle: string, mode: RepairMode): number {
    const data = this.#vehicles.get(vehicle);
    if (!data) return 0;
    return Math.trunc(data.cost[mode] * this.#modFactor(profile, data, mode));
  }

  /** Repair cost per minute of lifetime, scaled by the same modification factor as the full cost (inferred). */
  costPerMinute(profile: BlkBlock, vehicle: string, mode: RepairMode): number {
    const data = this.#vehicles.get(vehicle);
    if (!data) return 0;
    return data.costPerMin[mode] * this.#modFactor(profile, data, mode);
  }

  currentCost(profile: BlkBlock, vehicle: string): number {
    const condition = vehicleCondition(profile, vehicle);
    if (!condition || condition.hp >= 1) return 0;
    const full = this.fullCost(profile, vehicle, repairModeOf(condition.lastGameMode));
    if (full < 1) return 0;
    return Math.max(1, Math.trunc((1 - condition.hp) * full));
  }

  #modFactor(profile: BlkBlock, data: VehicleRepair, mode: RepairMode): number {
    let factor = 1;
    for (const [mod, coefs] of Object.entries(data.modCoefs)) {
      if (ownsModification(profile, data.name, mod)) factor += coefs[mode];
    }
    return factor;
  }
}
