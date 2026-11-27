/**
 * Session-level extra crew slot selection for Ground RB killstreak aircraft
 * (nuclear bombers from `gameplay.blk/missionSupportPlane`, strike UCAVs from `wpcost.blk`)
 * and `gameplay.blk/RandomSpawnUnits` auto-supplemented lineup slots.
 */
import { randomInt } from 'node:crypto';
import type {
  BattleSpawnRulesData,
  NuclearAircraftEntry,
  NuclearPresetBracket,
  RandomSpawnCandidate,
  RandomSpawnGroupRule,
} from '../game-data/datasets/battle-spawn-rules.ts';
import type { CatalogueVehicle } from '../game-data/datasets/vehicle-catalogue.ts';
import type { GameModeDeclaration } from '../game-modes/catalogue/game-mode-declaration.ts';
import { unitClassOfExpClass, vehicleMrank } from './battle-ranks.ts';

/** Ground RB persistent spawn-point cost for strike UCAVs (`ucav_*_killstreak`). */
const STRIKE_UCAV_SPAWN_SCORE = 750;
/** Standard maximum rank spread below `economicRankHistorical` where strike UCAVs appear. */
const STRIKE_UCAV_MAX_RANK_DIFF = 2;
/** Engine bitmask limit on crew slots (`LMP_MP_OFF_BROKEN_SLOTS_MASK` is `uint32_t`). */
const MAX_BATTLE_CREW_SLOTS = 32;

export interface ExtraBattleSlot {
  readonly unitName: string;
  readonly persistentCost: number;
  readonly spaded: boolean;
  readonly forceWeapon?: string;
  readonly groupName?: string;
}

export interface ExtraBattleSlotsInput {
  readonly country: string;
  readonly slotVehicles: readonly string[];
  readonly declaration: GameModeDeclaration;
  readonly sessionMaxMrank: number;
  readonly vehiclesByName: ReadonlyMap<string, CatalogueVehicle>;
  readonly rules?: BattleSpawnRulesData;
}

export interface ExtraBattleSlotsPlan {
  readonly extraBattleSlots: readonly ExtraBattleSlot[];
  readonly randomUnits: Readonly<Record<string, readonly string[]>>;
  readonly randomUnitsEventName?: string;
}

export function selectExtraBattleSlots(input: ExtraBattleSlotsInput): ExtraBattleSlotsPlan {
  const { rules, declaration, slotVehicles } = input;
  const maxExtra = Math.max(0, MAX_BATTLE_CREW_SLOTS - slotVehicles.length);
  if (!rules || declaration.multiSlot === false || maxExtra === 0) {
    return { extraBattleSlots: [], randomUnits: {} };
  }

  const slots: ExtraBattleSlot[] = [];
  if (declaration.requiredClass === 'tank' && declaration.difficulty === 'realistic') {
    const nuclear = pickNuclearSlot(input.country, input.sessionMaxMrank, rules.nuclearBrackets);
    if (nuclear) slots.push(nuclear);
    const ucav = pickStrikeUcavSlot(input.country, input.sessionMaxMrank, rules);
    if (ucav) slots.push(ucav);
  }

  const randomPlan = pickRandomSpawnSlots(input, rules);
  slots.push(...randomPlan.slots);

  return {
    extraBattleSlots: slots.slice(0, maxExtra),
    randomUnits: randomPlan.randomUnits,
    ...(randomPlan.eventName ? { randomUnitsEventName: randomPlan.eventName } : {}),
  };
}

function pickNuclearSlot(
  country: string,
  sessionMaxMrank: number,
  brackets: readonly NuclearPresetBracket[],
): ExtraBattleSlot | undefined {
  if (brackets.length === 0) return undefined;
  const minNuclearRank = brackets[0]!.minMrank;
  if (sessionMaxMrank < minNuclearRank) return undefined;

  const matchingBracket = brackets.find((b) => sessionMaxMrank >= b.minMrank && sessionMaxMrank <= b.maxMrank)
    ?? (sessionMaxMrank > brackets[brackets.length - 1]!.maxMrank ? brackets[brackets.length - 1] : undefined);
  if (!matchingBracket) return undefined;

  const countryEntries = matchingBracket.entries.filter((entry) => entry.country === country);
  if (countryEntries.length === 0) return undefined;

  const chosen = chooseBestNuclearEntry(countryEntries, sessionMaxMrank);
  return {
    unitName: chosen.unitName,
    persistentCost: matchingBracket.spawnScore,
    spaded: true,
    forceWeapon: chosen.weapon,
  };
}

function chooseBestNuclearEntry(
  entries: readonly NuclearAircraftEntry[],
  sessionMaxMrank: number,
): NuclearAircraftEntry {
  const withinRank = entries.filter((entry) => entry.tankRealisticMrank <= sessionMaxMrank);
  if (withinRank.length > 0) {
    const highestRank = withinRank.reduce((max, entry) => Math.max(max, entry.tankRealisticMrank), 0);
    const tied = withinRank.filter((entry) => entry.tankRealisticMrank === highestRank);
    return tied[randomInt(tied.length)]!;
  }
  const lowestRank = entries.reduce((min, entry) => Math.min(min, entry.tankRealisticMrank), Infinity);
  const fallback = entries.filter((entry) => entry.tankRealisticMrank === lowestRank);
  return fallback[randomInt(fallback.length)]!;
}

function pickStrikeUcavSlot(
  country: string,
  sessionMaxMrank: number,
  rules: BattleSpawnRulesData,
): ExtraBattleSlot | undefined {
  const ucav = rules.strikeUcavs.find((entry) => entry.country === country);
  if (!ucav) return undefined;
  const minSessionRank = Math.max(0, ucav.historicalMrank - STRIKE_UCAV_MAX_RANK_DIFF);
  if (sessionMaxMrank < minSessionRank) return undefined;
  return {
    unitName: ucav.unitName,
    persistentCost: STRIKE_UCAV_SPAWN_SCORE,
    spaded: true,
    ...(ucav.weapon ? { forceWeapon: ucav.weapon } : {}),
  };
}

function pickRandomSpawnSlots(
  input: ExtraBattleSlotsInput,
  rules: BattleSpawnRulesData,
): {
  readonly eventName?: string;
  readonly slots: readonly ExtraBattleSlot[];
  readonly randomUnits: Readonly<Record<string, readonly string[]>>;
} {
  const eventName = resolveRandomSpawnEventName(input.declaration);
  if (!eventName) return { slots: [], randomUnits: {} };
  const eventRule = rules.randomSpawnEvents.find((entry) => entry.eventName === eventName);
  const groups = eventRule?.countries[input.country];
  if (!groups || groups.length === 0) return { slots: [], randomUnits: {} };

  const playerTopMrank = topAllowedLineupMrank(input.slotVehicles, input.declaration, input.vehiclesByName);
  const equipped = new Set(input.slotVehicles);
  const slots: ExtraBattleSlot[] = [];
  const randomUnits: Record<string, readonly string[]> = {};

  for (const group of groups) {
    if (playerTopMrank < group.minPlayerMRank) continue;
    if (input.sessionMaxMrank - playerTopMrank > group.maxDiffBetweenTopUnitAndSessionRank) continue;
    const minWindowRank = Math.max(0, playerTopMrank - group.mRanksCount);
    if (!lineupNeedsRandomGroup(group.groupName, input.slotVehicles, minWindowRank, input.declaration, input.vehiclesByName)) {
      continue;
    }
    const candidates = filterGroupCandidates(group, minWindowRank, playerTopMrank, equipped, input.declaration, input.vehiclesByName);
    if (candidates.length === 0) continue;

    const chosen = candidates[randomInt(candidates.length)]!;
    randomUnits[group.groupName] = candidates.map((candidate) => candidate.unitName);
    slots.push({
      unitName: chosen.unitName,
      persistentCost: 0,
      spaded: true,
      groupName: group.groupName,
      ...(chosen.forceWeapon ? { forceWeapon: chosen.forceWeapon } : {}),
    });
  }

  if (slots.length === 0) return { slots: [], randomUnits: {} };
  return { eventName, slots, randomUnits };
}

function resolveRandomSpawnEventName(declaration: GameModeDeclaration): string | undefined {
  if (declaration.requiredClass === 'tank') {
    if (declaration.difficulty === 'realistic') return 'tank_random_battles_historical_base';
    if (declaration.difficulty === 'arcade') return 'tank_event_in_random_battles_arcade';
  }
  if (declaration.requiredClass === 'ship') {
    if (declaration.difficulty === 'realistic') return 'ship_event_in_random_battles_realistic';
    if (declaration.difficulty === 'arcade') return 'ship_event_in_random_battles_arcade';
  }
  return undefined;
}

function topAllowedLineupMrank(
  slotVehicles: readonly string[],
  declaration: GameModeDeclaration,
  byName: ReadonlyMap<string, CatalogueVehicle>,
): number {
  const allowed = new Set(declaration.allowedClasses);
  let top = 0;
  for (const name of slotVehicles) {
    const vehicle = byName.get(name);
    const cls = vehicle && unitClassOfExpClass(vehicle.unitClass);
    if (!vehicle || !cls || !allowed.has(cls)) continue;
    top = Math.max(top, vehicleMrank(vehicle, declaration.difficulty, declaration.requiredClass));
  }
  return top;
}

function lineupNeedsRandomGroup(
  groupName: string,
  slotVehicles: readonly string[],
  minWindowRank: number,
  declaration: GameModeDeclaration,
  byName: ReadonlyMap<string, CatalogueVehicle>,
): boolean {
  let matching = 0;
  for (const name of slotVehicles) {
    const vehicle = byName.get(name);
    if (!vehicle) continue;
    const rank = vehicleMrank(vehicle, declaration.difficulty, declaration.requiredClass);
    if (groupName === 'spaa') {
      if (vehicle.unitClass === 'exp_SPAA' && rank >= minWindowRank) matching++;
    } else if (groupName === 'tank') {
      if (unitClassOfExpClass(vehicle.unitClass) === 'tank' && vehicle.unitClass !== 'exp_SPAA' && rank >= minWindowRank) {
        matching++;
      }
    } else if (groupName === 'bomber') {
      if (vehicle.unitClass === 'exp_bomber' || vehicle.unitClass === 'exp_assault') matching++;
    } else if (groupName === 'fighter') {
      if (vehicle.unitClass === 'exp_fighter') matching++;
    }
  }
  return groupName === 'tank' ? matching < 2 : matching < 1;
}

function filterGroupCandidates(
  group: RandomSpawnGroupRule,
  minWindowRank: number,
  maxWindowRank: number,
  equipped: ReadonlySet<string>,
  declaration: GameModeDeclaration,
  byName: ReadonlyMap<string, CatalogueVehicle>,
): RandomSpawnCandidate[] {
  const inWindow = group.units.filter((candidate) => {
    if (equipped.has(candidate.unitName)) return false;
    const vehicle = byName.get(candidate.unitName);
    if (!vehicle) return false;
    const rank = vehicleMrank(vehicle, declaration.difficulty, declaration.requiredClass);
    return rank >= minWindowRank && rank <= maxWindowRank;
  });
  if (inWindow.length > 0) return inWindow;

  const lowerCandidates = group.units
    .flatMap((candidate) => {
      if (equipped.has(candidate.unitName)) return [];
      const vehicle = byName.get(candidate.unitName);
      if (!vehicle) return [];
      const rank = vehicleMrank(vehicle, declaration.difficulty, declaration.requiredClass);
      return rank <= maxWindowRank ? [{ candidate, rank }] : [];
    });
  if (lowerCandidates.length === 0) return [];
  const bestRank = lowerCandidates.reduce((max, item) => Math.max(max, item.rank), 0);
  return lowerCandidates.filter((item) => item.rank === bestRank).map((item) => item.candidate);
}
