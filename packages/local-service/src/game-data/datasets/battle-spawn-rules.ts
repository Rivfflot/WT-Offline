/**
 * Dataset: Ground RB special spawn aircraft (`missionSupportPlane` nuclear bombers and
 * `ucav_*_killstreak` strike UCAVs) and `RandomSpawnUnits` auto-supplemented vehicle pools.
 *
 * aces.vromfs.bin config/gameplay.blk
 *   missionSupportPlane{ tank_event_in_random_battles_historical{ UnitPreset{ ... } } }
 *   RandomSpawnUnits{ <eventName>{ <country>{ <group>{ minPlayerMRank:i ... <unit>{ ... } } } } }
 * char.vromfs.bin config/wpcost.blk
 *   <unit>_killstreak{ country:t economicRankHistorical:i economicRankTankHistorical:i weapons{ ... } }
 */
import { findBlock, findParam, type BlkBlock } from '@wto/blk';
import { numberField, stringField } from './blk-fields.ts';
import type { Dataset } from './dataset.ts';

export interface NuclearAircraftEntry {
  readonly country: string;
  readonly unitName: string;
  readonly weapon: string;
  readonly tankRealisticMrank: number;
}

export interface NuclearPresetBracket {
  readonly minMrank: number;
  readonly maxMrank: number;
  readonly spawnScore: number;
  readonly entries: readonly NuclearAircraftEntry[];
}

export interface StrikeUcavEntry {
  readonly country: string;
  readonly unitName: string;
  readonly weapon: string;
  readonly historicalMrank: number;
}

export interface RandomSpawnCandidate {
  readonly unitName: string;
  readonly forceWeapon?: string;
}

export interface RandomSpawnGroupRule {
  readonly groupName: string;
  readonly minPlayerMRank: number;
  readonly maxDiffBetweenTopUnitAndSessionRank: number;
  readonly mRanksCount: number;
  readonly units: readonly RandomSpawnCandidate[];
}

export interface RandomSpawnEventRule {
  readonly eventName: string;
  readonly countries: Readonly<Record<string, readonly RandomSpawnGroupRule[]>>;
}

export interface BattleSpawnRulesData {
  readonly nuclearBrackets: readonly NuclearPresetBracket[];
  readonly strikeUcavs: readonly StrikeUcavEntry[];
  readonly randomSpawnEvents: readonly RandomSpawnEventRule[];
}

const STRIKE_UCAV_PATTERN = /^ucav_.*_killstreak$/;

export const battleSpawnRules: Dataset<BattleSpawnRulesData> = {
  id: 'battle-spawn-rules',
  version: 1,
  extract: (source) => {
    const gameplay = source.readBlk('aces.vromfs.bin', 'config/gameplay.blk');
    const wpcost = source.readBlk('char.vromfs.bin', 'config/wpcost.blk');
    const wpcostByUnit = new Map(wpcost.blocks.map((block) => [block.name, block]));
    return {
      nuclearBrackets: extractNuclearBrackets(gameplay, wpcostByUnit),
      strikeUcavs: extractStrikeUcavs(wpcost.blocks),
      randomSpawnEvents: extractRandomSpawnEvents(gameplay),
    };
  },
};

function extractNuclearBrackets(
  gameplay: BlkBlock,
  wpcostByUnit: ReadonlyMap<string, BlkBlock>,
): NuclearPresetBracket[] {
  const msp = findBlock(gameplay, 'missionSupportPlane');
  const tankRb = msp && findBlock(msp, 'tank_event_in_random_battles_historical');
  if (!tankRb) return [];

  const brackets: NuclearPresetBracket[] = [];
  for (const preset of tankRb.blocks) {
    if (preset.name !== 'UnitPreset') continue;
    if (stringField(preset, 'killStreakTagName') !== 'bomber_nuclear') continue;
    const range = ipoint2Field(preset, 'rankRange');
    const spawnScore = numberField(preset, 'spawnScoreToUse');
    if (!range || spawnScore === undefined || spawnScore <= 0) continue;

    const entries: NuclearAircraftEntry[] = [];
    for (const countryBlk of preset.blocks) {
      if (!countryBlk.name.startsWith('country_')) continue;
      const unitName = stringField(countryBlk, 'unitName') ?? '';
      const weapon = stringField(countryBlk, 'weapon') ?? '';
      if (!unitName || !weapon) continue;
      const costBlk = wpcostByUnit.get(unitName);
      const tankRealisticMrank = (costBlk && (
        numberField(costBlk, 'economicRankTankHistorical')
        ?? numberField(costBlk, 'economicRankHistorical')
        ?? numberField(costBlk, 'economicRank')
      )) ?? range[0];
      entries.push({ country: countryBlk.name, unitName, weapon, tankRealisticMrank });
    }
    if (entries.length > 0) {
      brackets.push({ minMrank: range[0], maxMrank: range[1], spawnScore, entries });
    }
  }
  return brackets.sort((a, b) => a.minMrank - b.minMrank);
}

function extractStrikeUcavs(wpcostBlocks: readonly BlkBlock[]): StrikeUcavEntry[] {
  const entries: StrikeUcavEntry[] = [];
  for (const unitBlk of wpcostBlocks) {
    if (!STRIKE_UCAV_PATTERN.test(unitBlk.name)) continue;
    const country = stringField(unitBlk, 'country') ?? '';
    if (!country.startsWith('country_')) continue;
    const historicalMrank = numberField(unitBlk, 'economicRankTankHistorical')
      ?? numberField(unitBlk, 'economicRankHistorical')
      ?? numberField(unitBlk, 'economicRank')
      ?? 0;
    const weapon = pickArmedUcavWeapon(unitBlk);
    entries.push({ country, unitName: unitBlk.name, weapon, historicalMrank });
  }
  return entries;
}

function pickArmedUcavWeapon(unitBlk: BlkBlock): string {
  const weaponsBlk = findBlock(unitBlk, 'weapons');
  const presets = (weaponsBlk?.blocks ?? []).filter((b) =>
    b.name !== 'custom_presets'
    && !b.name.startsWith('bombguns_')
    && !b.name.startsWith('containers_')
    && !b.name.startsWith('rocketguns_'));
  const armed = presets.find((preset) =>
    (numberField(preset, 'atgmMaxDistance') ?? 0) > 0
    || (numberField(preset, 'totalBombRocketMass') ?? 0) > 0
    || (numberField(preset, 'totalGuidedBombMass') ?? 0) > 0);
  return armed?.name ?? presets[0]?.name ?? '';
}

function extractRandomSpawnEvents(gameplay: BlkBlock): RandomSpawnEventRule[] {
  const root = findBlock(gameplay, 'RandomSpawnUnits');
  if (!root) return [];
  const events: RandomSpawnEventRule[] = [];
  for (const eventBlk of root.blocks) {
    const countries: Record<string, RandomSpawnGroupRule[]> = {};
    for (const countryBlk of eventBlk.blocks) {
      if (!countryBlk.name.startsWith('country_')) continue;
      const groups: RandomSpawnGroupRule[] = [];
      for (const groupBlk of countryBlk.blocks) {
        const minPlayerMRank = numberField(groupBlk, 'minPlayerMRank') ?? 0;
        const maxDiff = numberField(groupBlk, 'maxDiffBetweenTopUnitAndSessionRank') ?? 0;
        const mRanksCount = numberField(groupBlk, 'mRanksCount') ?? 0;
        const units: RandomSpawnCandidate[] = groupBlk.blocks
          .filter((u) => u.name.length > 0)
          .map((u) => {
            const forceWeapon = stringField(u, 'forceWeapon');
            return forceWeapon ? { unitName: u.name, forceWeapon } : { unitName: u.name };
          });
        if (units.length > 0) {
          groups.push({
            groupName: groupBlk.name,
            minPlayerMRank,
            maxDiffBetweenTopUnitAndSessionRank: maxDiff,
            mRanksCount,
            units,
          });
        }
      }
      if (groups.length > 0) countries[countryBlk.name] = groups;
    }
    events.push({ eventName: eventBlk.name, countries });
  }
  return events;
}

function ipoint2Field(block: BlkBlock, name: string): readonly [number, number] | undefined {
  const value = findParam(block, name)?.value;
  if (value?.type === 'ipoint2') return value.value;
  return undefined;
}
