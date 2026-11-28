/**
 * How one battle moves the player's wager (wager items, config/items.blk wagerParams; started by
 * cln_set_current_wager, items/item-activation.ts). Pure: the settlement writes the result
 * (battle-items.ts). Online the server does this; the client shows the stage (EULT_CHARD_AWARD
 * WagerStageWin / WagerStageFail / WagerWin / WagerFail) and the stake table.
 *
 * - A battle counts when wagerParams/active holds. Its mode maxUnitsRankOnStartMission means, as the
 *   client describes it (scripts unlocks/unlocksConditions.nut), that at least one crew-slot vehicle
 *   has rank >= minRank and none has rank > maxRank. Conditions: "online" holds (a LocalMP battle
 *   stands in for an online one, offline design); eventMode is_event:b=no holds in random battles;
 *   missionPostfix as for battle awards; "inSquad" never holds (no squads offline); unknown ones do not.
 * - A counted battle completes a stage when wagerParams/win holds in it ("The above conditions must
 *   be fulfilled within a single battle"): missionsWon = the battle is won; killedPlayersScore =
 *   kills of players x mulArcade / mulRealistic / mulHardcore >= num; unlocks = at least num
 *   (all when num is missing, as the client counts it) of the listed battle awards, hidden ones
 *   included. Otherwise it is a failed battle ("Battles in which a new stage was not achieved").
 * - The wager ends at maxWins stages (WagerWin) or maxFails failed battles (WagerFail). Either way
 *   it pays the reward of the stages reached (community descriptions; the official text is not
 *   found): the winParams reward with the highest param <= stages, each kind a x stake x stages^b + c
 *   (itemWager.nut getRewardValueByNumWins). The stake is not returned.
 */
import type { WagerDefinition, WagerRewardKind } from '../game-data/datasets/item-catalogue.ts';
import type { StreakCondition } from '../game-data/datasets/battle-streaks.ts';
import type { EconomyDifficulty } from '../game-data/datasets/battle-economy.ts';
import { ExpEvent } from './battle-economy.ts';
import type { ReportedCombatEvent } from './battle-report.ts';

export type WagerStageResult = 'WagerStageWin' | 'WagerStageFail' | 'WagerWin' | 'WagerFail';

export interface WagerBattleFacts {
  readonly won: boolean;
  readonly events: readonly ReportedCombatEvent[];
  /** Ids of the battle awards earned, hidden ones included. */
  readonly awards: ReadonlyMap<string, number>;
  readonly difficulty: EconomyDifficulty;
  readonly missionName: string;
  readonly randomBattle: boolean;
  /** Ranks of the vehicles in the battle country's crew slots. */
  readonly lineupRanks: readonly number[];
}

export interface WagerState {
  readonly stake: number;
  readonly numWins: number;
  readonly numBattles: number;
}

export interface WagerBattleOutcome {
  readonly result: WagerStageResult;
  readonly numWins: number;
  readonly numBattles: number;
  readonly numFails: number;
  readonly ended: boolean;
  /** Paid when the wager ended. */
  readonly reward: Readonly<Partial<Record<WagerRewardKind, number>>>;
}

const KILL_CODES: ReadonlySet<number> = new Set([ExpEvent.KILL, ExpEvent.KILL_GROUND, ExpEvent.KILL_HUMAN]);
const MUL_NAMES: Readonly<Record<EconomyDifficulty, string>> = { arcade: 'mulArcade', historical: 'mulRealistic', simulation: 'mulHardcore' };

/** Undefined when the battle does not count for the wager. */
export function wagerBattle(def: WagerDefinition, state: WagerState, facts: WagerBattleFacts): WagerBattleOutcome | undefined {
  if (!isCounted(def, facts)) return undefined;
  const stageWon = isStageWon(def, facts);
  const numWins = state.numWins + (stageWon ? 1 : 0);
  const numBattles = state.numBattles + 1;
  const numFails = numBattles - numWins;
  const won = def.maxWins > 0 && numWins >= def.maxWins;
  const failed = !won && def.maxFails > 0 && numFails >= def.maxFails;
  const ended = won || failed;
  return {
    result: won ? 'WagerWin' : failed ? 'WagerFail' : stageWon ? 'WagerStageWin' : 'WagerStageFail',
    numWins,
    numBattles,
    numFails,
    ended,
    reward: ended ? wagerReward(def, numWins, state.stake) : {},
  };
}

export function wagerReward(def: WagerDefinition, stages: number, stake: number): Partial<Record<WagerRewardKind, number>> {
  const entry = [...def.rewards].reverse().find((reward) => reward.stage <= stages);
  if (!entry || stages < 1) return {};
  const out: Partial<Record<WagerRewardKind, number>> = {};
  for (const [kind, terms] of Object.entries(entry.terms) as [WagerRewardKind, readonly [number, number, number]][]) {
    const [a, b, c] = terms;
    const value = Math.round(a * stake * stages ** b + c);
    if (value > 0) out[kind] = value;
  }
  return out;
}

function isCounted(def: WagerDefinition, facts: WagerBattleFacts): boolean {
  const active = def.active;
  if (!active) return true;
  if (active.type === 'maxUnitsRankOnStartMission') {
    const minRank = numberParam(active.params, 'minRank') ?? 0;
    const maxRank = numberParam(active.params, 'maxRank');
    if (facts.lineupRanks.length === 0) return false;
    if (maxRank !== undefined && Math.max(...facts.lineupRanks) > maxRank) return false;
    if (!facts.lineupRanks.some((rank) => rank >= minRank)) return false;
  } else if (active.type !== '') {
    return false;
  }
  return active.conditions.every((condition) => conditionHolds(condition, facts));
}

function conditionHolds(condition: StreakCondition, facts: WagerBattleFacts): boolean {
  const p = condition.params;
  switch (condition.type) {
    case 'online':
      return true;
    case 'eventMode':
      if ((p.event_name ?? []).length > 0 || p.for_clans_only?.[0] === true) return false;
      return p.is_event?.[0] === false ? facts.randomBattle : !facts.randomBattle;
    case 'missionPostfix': {
      const listed = (p.postfix ?? []).some((postfix) => facts.missionName.endsWith(String(postfix)));
      return p.allowed?.[0] === false ? !listed : listed;
    }
    default:
      return false;
  }
}

function isStageWon(def: WagerDefinition, facts: WagerBattleFacts): boolean {
  const win = def.win;
  if (!win) return false;
  const p = win.params;
  switch (win.type) {
    case 'missionsWon':
      return facts.won;
    case 'killedPlayersScore': {
      const kills = facts.events.filter((e) => KILL_CODES.has(e.code) && e.victimIsPlayer && !e.friendly).length;
      return kills * (numberParam(p, MUL_NAMES[facts.difficulty]) ?? 1) >= (numberParam(p, 'num') ?? 1);
    }
    case 'unlocks': {
      const listed = (p.unlock ?? []).map(String);
      const earned = listed.filter((id) => (facts.awards.get(id) ?? 0) > 0).length;
      return listed.length > 0 && earned >= (numberParam(p, 'num') ?? listed.length);
    }
    default:
      return false;
  }
}

function numberParam(p: Readonly<Record<string, readonly unknown[]>>, name: string): number | undefined {
  const value = p[name]?.[0];
  return typeof value === 'number' ? value : undefined;
}
