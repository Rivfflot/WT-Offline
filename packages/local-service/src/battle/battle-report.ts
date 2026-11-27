/**
 * Battle debriefing report schema and DataBlock parser for `cln_wto_finish_battle`,
 * including per-unit and top-level reward categories mapped to `EULT_SESSION_RESULT`
 * `body/container` event blocks (`scripts/userlog/getuserlogbattlerewardstable.nut`).
 */
import { findBlock, type BlkBlock } from '@wto/blk';

export type BattleOutcomeKind = 'win' | 'lose' | 'running';

export interface RewardCategoryStat {
  readonly count: number;
  readonly wp: number;
  readonly exp: number;
}

export interface RewardCategorySpec {
  readonly category: string;
  readonly containerId: string;
  readonly victimUnitFileName?: string;
  readonly singleSummaryEvent?: boolean;
}

export const REWARD_CATEGORY_SPECS: readonly RewardCategorySpec[] = [
  { category: 'AirKills', containerId: 'eventKill' },
  { category: 'GroundKills', containerId: 'eventKillGround' },
  { category: 'NavalKills', containerId: 'eventKillGround', victimUnitFileName: 'ships/' },
  { category: 'HumanKills', containerId: 'eventKillHuman' },
  { category: 'Assist', containerId: 'eventAssist' },
  { category: 'AirSevereDamage', containerId: 'eventSevereDamage' },
  { category: 'ShipSevereDamage', containerId: 'eventSevereDamage' },
  { category: 'Critical', containerId: 'eventCriticalHit' },
  { category: 'Hit', containerId: 'eventHit' },
  { category: 'Takeoffs', containerId: 'eventTakeoff' },
  { category: 'Landings', containerId: 'eventLanding' },
  { category: 'MissileEvade', containerId: 'eventMissileEvade' },
  { category: 'ShellInterception', containerId: 'eventShellInterception' },
  { category: 'Captures', containerId: 'eventCaptureZone' },
  { category: 'SectorCapture', containerId: 'eventSectorCapture' },
  { category: 'SuppliesDelivery', containerId: 'eventSuppliesDelivery' },
  { category: 'SuppliesReturn', containerId: 'eventSuppliesReturn' },
  { category: 'SuppliesDestroy', containerId: 'eventSuppliesDestroy' },
  { category: 'SuppliesEscort', containerId: 'eventSuppliesEscort' },
  { category: 'Destruction', containerId: 'eventDestroyZone' },
  { category: 'Damage', containerId: 'eventDamageZone' },
  { category: 'Scout', containerId: 'eventScout' },
  { category: 'ScoutCriticalHit', containerId: 'eventScoutCriticalHit' },
  { category: 'ScoutKill', containerId: 'eventScoutKill' },
  { category: 'ScoutKillUnknown', containerId: 'eventScoutKill' },
  { category: 'TimedAward', containerId: 'eventTimedAward' },
  { category: 'Unlocks', containerId: 'eventStreak' },
  { category: 'BattleTime', containerId: 'eventBattletime', singleSummaryEvent: true },
];

export interface VehicleBattleStats {
  readonly vehicle: string;
  readonly wpTotal: number;
  readonly expTotal: number;
  readonly expModsTotal: number;
  readonly expUnitTotal: number;
  readonly wpMission: number;
  readonly expSkillBonusTotal: number;
  readonly expSkillBonusLevel: number;
  readonly sessionTime: number;
  readonly battleTime: number;
  readonly rewards: Readonly<Record<string, RewardCategoryStat>>;
}

export interface BattleReport {
  readonly sessionId: string;
  readonly country: string;
  readonly outcome: BattleOutcomeKind;
  readonly localTeam: number;
  readonly teamAScore: number;
  readonly teamBScore: number;
  readonly teamAKills: number;
  readonly teamBKills: number;
  readonly wpTotal: number;
  readonly expTotal: number;
  readonly expFree: number;
  readonly wpMission: number;
  readonly wpTeamKills: number;
  readonly expSkillBonusTotal: number;
  readonly expSkillBonusLevel: number;
  readonly activity: number;
  readonly sessionTime: number;
  readonly battleTime: number;
  readonly rewards: Readonly<Record<string, RewardCategoryStat>>;
  readonly usedSpares: Readonly<Record<string, number>>;
  readonly vehicles: readonly VehicleBattleStats[];
}

export function parseBattleReport(payload: BlkBlock): BattleReport | undefined {
  const sessionId = strOf(payload, 'sessionId');
  if (!sessionId || !/^[0-9a-f]{16}$/i.test(sessionId)) return undefined;
  const rawOutcome = strOf(payload, 'outcome');
  const outcome: BattleOutcomeKind = rawOutcome === 'win' || rawOutcome === 'lose' ? rawOutcome : 'running';
  const vehiclesBlock = findBlock(payload, 'vehicles');
  const vehicles: VehicleBattleStats[] = (vehiclesBlock?.blocks ?? [])
    .filter((block) => block.name.length > 0)
    .map((block) => ({
      vehicle: block.name,
      wpTotal: intOf(block, 'wpTotal'),
      expTotal: intOf(block, 'expTotal'),
      expModsTotal: intOf(block, 'expModsTotal'),
      expUnitTotal: intOf(block, 'expUnitTotal'),
      wpMission: intOf(block, 'wpMission'),
      expSkillBonusTotal: intOf(block, 'expSkillBonusTotal'),
      expSkillBonusLevel: intOf(block, 'expSkillBonusLevel'),
      sessionTime: realOf(block, 'sessionTime'),
      battleTime: realOf(block, 'battleTime'),
      rewards: parseRewardMap(findBlock(block, 'rewards')),
    }));
  return {
    sessionId: sessionId.toLowerCase(),
    country: strOf(payload, 'country') ?? '',
    outcome,
    localTeam: intOf(payload, 'localTeam', 1),
    teamAScore: intOf(payload, 'teamAScore'),
    teamBScore: intOf(payload, 'teamBScore'),
    teamAKills: intOf(payload, 'teamAKills'),
    teamBKills: intOf(payload, 'teamBKills'),
    wpTotal: intOf(payload, 'wpTotal'),
    expTotal: intOf(payload, 'expTotal'),
    expFree: intOf(payload, 'expFree'),
    wpMission: intOf(payload, 'wpMission'),
    wpTeamKills: intOf(payload, 'wpTeamKills'),
    expSkillBonusTotal: intOf(payload, 'expSkillBonusTotal'),
    expSkillBonusLevel: intOf(payload, 'expSkillBonusLevel'),
    activity: realOf(payload, 'activity'),
    sessionTime: realOf(payload, 'sessionTime'),
    battleTime: realOf(payload, 'battleTime'),
    rewards: parseRewardMap(findBlock(payload, 'rewards')),
    usedSpares: parseSpareMap(findBlock(payload, 'spares')),
    vehicles,
  };
}

function parseRewardMap(rewardsBlk: BlkBlock | undefined): Record<string, RewardCategoryStat> {
  const out: Record<string, RewardCategoryStat> = {};
  if (!rewardsBlk) return out;
  for (const catBlk of rewardsBlk.blocks) {
    if (!catBlk.name) continue;
    const count = Math.max(0, intOf(catBlk, 'count'));
    const wp = Math.max(0, intOf(catBlk, 'wp'));
    const exp = Math.max(0, intOf(catBlk, 'exp'));
    if (count > 0 || wp > 0 || exp > 0) out[catBlk.name] = { count, wp, exp };
  }
  return out;
}

function parseSpareMap(sparesBlk: BlkBlock | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!sparesBlk) return out;
  for (const param of sparesBlk.params) {
    if (!param.name) continue;
    const count = param.value.type === 'int' ? param.value.value : param.value.type === 'int64' ? Number(param.value.value) : 0;
    if (count > 0) out[param.name] = count;
  }
  return out;
}

function strOf(block: BlkBlock, name: string): string | undefined {
  const value = block.params.find((p) => p.name === name)?.value;
  return value?.type === 'string' ? value.value : undefined;
}

function intOf(block: BlkBlock, name: string, fallback = 0): number {
  const value = block.params.find((p) => p.name === name)?.value;
  if (value?.type === 'int') return value.value;
  if (value?.type === 'int64') return Number(value.value);
  return fallback;
}

function realOf(block: BlkBlock, name: string): number {
  const value = block.params.find((p) => p.name === name)?.value;
  if (value?.type === 'real') return value.value;
  if (value?.type === 'int') return value.value;
  return 0;
}
