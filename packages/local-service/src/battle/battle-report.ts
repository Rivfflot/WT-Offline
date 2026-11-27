/**
 * The battle report of `cln_wto_finish_battle` (gui-patches/battle/report-local-battle-settlement):
 * what happened in the battle, as facts only. The client sends no money; the local service
 * prices every event (battle-economy.ts).
 *
 *   sessionId:t   outcome:t ("win" | "lose" | "running")   localTeam:i
 *   teamAScore:i  teamBScore:i  sessionStart:r  sessionEnd:r   (mission time, seconds)
 *   lives{ life{ unit:t start:r end:r } ... }                 one per spawn of the local player
 *   events{ e{ time:r unit:t code:i expClass:t victim:t victimIsPlayer:b friendly:b
 *              modifier:t damage:i } ... }                    the local player's combat events
 *   spares{ <unit>:i ... }                                    backup vehicles used
 */
import { findBlock, type BlkBlock } from '@wto/blk';
import type { CombatEventFact } from './battle-economy.ts';

export type BattleOutcomeKind = 'win' | 'lose' | 'running';

export interface BattleLife {
  readonly unit: string;
  readonly start: number;
  readonly end: number;
}

export interface ReportedCombatEvent extends CombatEventFact {
  readonly time: number;
  readonly unit: string;
  readonly victim: string;
  readonly modifier: string;
}

export interface BattleReport {
  readonly sessionId: string;
  readonly outcome: BattleOutcomeKind;
  readonly localTeam: number;
  readonly teamAScore: number;
  readonly teamBScore: number;
  readonly sessionStart: number;
  readonly sessionEnd: number;
  readonly lives: readonly BattleLife[];
  readonly events: readonly ReportedCombatEvent[];
  readonly usedSpares: Readonly<Record<string, number>>;
}

/** Undefined when the report is malformed; lives and events that make no sense are dropped. */
export function parseBattleReport(payload: BlkBlock): BattleReport | undefined {
  const sessionId = strOf(payload, 'sessionId');
  if (!sessionId || !/^[0-9a-f]{16}$/i.test(sessionId)) return undefined;
  const rawOutcome = strOf(payload, 'outcome');
  const sessionStart = Math.max(0, realOf(payload, 'sessionStart'));
  const sessionEnd = Math.max(sessionStart, realOf(payload, 'sessionEnd'));
  const lives = (findBlock(payload, 'lives')?.blocks ?? []).flatMap((block): BattleLife[] => {
    const unit = strOf(block, 'unit');
    const start = Math.max(sessionStart, realOf(block, 'start'));
    const end = Math.min(sessionEnd, Math.max(start, realOf(block, 'end')));
    return unit ? [{ unit, start, end }] : [];
  });
  const livedUnits = new Set(lives.map((life) => life.unit));
  const events = (findBlock(payload, 'events')?.blocks ?? []).flatMap((block): ReportedCombatEvent[] => {
    const unit = strOf(block, 'unit');
    if (!unit || !livedUnits.has(unit)) return [];
    return [{
      time: realOf(block, 'time'),
      unit,
      code: intOf(block, 'code'),
      expClass: strOf(block, 'expClass') ?? '',
      victim: strOf(block, 'victim') ?? '',
      victimIsPlayer: boolOf(block, 'victimIsPlayer'),
      friendly: boolOf(block, 'friendly'),
      modifier: strOf(block, 'modifier') ?? '',
      damage: Math.max(0, intOf(block, 'damage')),
    }];
  });
  return {
    sessionId: sessionId.toLowerCase(),
    outcome: rawOutcome === 'win' || rawOutcome === 'lose' ? rawOutcome : 'running',
    localTeam: intOf(payload, 'localTeam', 1),
    teamAScore: intOf(payload, 'teamAScore'),
    teamBScore: intOf(payload, 'teamBScore'),
    sessionStart,
    sessionEnd,
    lives,
    events,
    usedSpares: parseSpareMap(findBlock(payload, 'spares')),
  };
}

function parseSpareMap(sparesBlk: BlkBlock | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const param of sparesBlk?.params ?? []) {
    const count = param.value.type === 'int' ? param.value.value : 0;
    if (param.name && count > 0) out[param.name] = count;
  }
  return out;
}

function strOf(block: BlkBlock, name: string): string | undefined {
  const value = block.params.find((p) => p.name === name)?.value;
  return value?.type === 'string' && value.value !== '' ? value.value : undefined;
}

function intOf(block: BlkBlock, name: string, fallback = 0): number {
  const value = block.params.find((p) => p.name === name)?.value;
  if (value?.type === 'int') return value.value;
  if (value?.type === 'int64') return Number(value.value);
  return fallback;
}

function realOf(block: BlkBlock, name: string): number {
  const value = block.params.find((p) => p.name === name)?.value;
  if (value?.type === 'real' || value?.type === 'int') return Number.isFinite(value.value) ? value.value : 0;
  return 0;
}

function boolOf(block: BlkBlock, name: string): boolean {
  const value = block.params.find((p) => p.name === name)?.value;
  return value?.type === 'bool' ? value.value : value?.type === 'int' ? value.value !== 0 : false;
}
