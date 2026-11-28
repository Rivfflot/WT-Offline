/**
 * Static spawn scores for the player's Ground Realistic lineup and support vehicles.
 * The parameter order and BR conversion follow globals/ranks_common_shared.nut
 * (get_spawn_score_param, get_unit_blk_economic_rank_by_mode, calcBattleRatingFromRank).
 * The linear BR discount and ten-point rounding are inferred from the data and observed
 * costs. Changing weapon and ammunition multipliers remain the stock client's job.
 */
import type { SpawnScoreRules } from '../game-data/datasets/battle-spawn-rules.ts';
import type { CatalogueVehicle } from '../game-data/datasets/vehicle-catalogue.ts';
import { vehicleTypeOfClass, type VehicleType } from '../research/vehicle-types.ts';
import type { ExtraBattleSlot } from './battle-extra-slots.ts';
import { vehicleMrank } from './battle-ranks.ts';

export interface BattleSpawnScore {
  readonly maxScore: number;
  readonly unitCosts: Readonly<Record<string, number>>;
}

/** Spawn score types used by ranks_common_shared.nut (boat and ship share one type). */
const SPAWN_TYPES: Readonly<Record<VehicleType, string>> = {
  Aircraft: 'Air',
  Helicopter: 'Air',
  Tank: 'Tank',
  Ship: 'Ship',
  Boat: 'Ship',
  Human: 'Human',
  Transport: 'Transport',
};

export function battleSpawnScore(
  lineup: readonly string[],
  extraSlots: readonly ExtraBattleSlot[],
  sessionMaxMrank: number,
  vehicles: ReadonlyMap<string, CatalogueVehicle>,
  rules: SpawnScoreRules,
): BattleSpawnScore {
  const override = rules.overrides.find(({ minMrank, maxMrank }) => sessionMaxMrank >= minMrank && sessionMaxMrank <= maxMrank);
  const params = {
    ...rules.common,
    ...rules.tankHistorical.classCosts,
    ...rules.tankHistorical.parameters,
    ...override?.classCosts,
    ...override?.parameters,
  };
  const base = params.base_respawn_points_coef ?? 450;
  const maxScore = Math.max(0, Math.round(base * (params.maxRespawnPointsMul ?? 1)));
  const maxBrDiff = params.max_br_diff ?? 1;
  const sessionBr = battleRating(sessionMaxMrank);
  const unitCosts: Record<string, number> = {};
  for (const unit of new Set([...lineup, ...extraSlots.map((slot) => slot.unitName)])) {
    if (unit === '') continue;
    const vehicle = vehicles.get(unit);
    const unitClass = vehicle?.unitClass || 'exp_zero';
    const multiplier = params[unit] ?? params[unitClass] ?? 0;
    if (multiplier <= 0) {
      unitCosts[unit] = 0;
      continue;
    }
    const type = vehicleTypeOfClass(unitClass);
    const spawnType = unitClass === 'exp_ai_sam_tracking_radar' ? 'Tank' : type ? SPAWN_TYPES[type] : 'Invalid';
    const rank = vehicle ? vehicleMrank(vehicle, 'realistic', 'tank') : sessionMaxMrank;
    const brDiff = Math.min(Math.max(0, sessionBr - battleRating(rank)), maxBrDiff);
    const discount = maxBrDiff > 0 ? (params[`br_diff_mul_${spawnType}`] ?? 0) * brDiff / maxBrDiff : 0;
    unitCosts[unit] = Math.max(1, Math.round(base * multiplier * (1 - discount) / 10) * 10);
  }
  for (const { unitName, persistentCost } of extraSlots) {
    if (persistentCost !== undefined && persistentCost > 0) unitCosts[unitName] = persistentCost;
  }
  return { maxScore, unitCosts };
}

function battleRating(mrank: number): number {
  return Math.round((mrank / 3 + 1) * 10) / 10;
}
