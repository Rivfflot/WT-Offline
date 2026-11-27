/**
 * Assemble and append full `EULT_SESSION_RESULT` (`type = 2`) battle mail entries into
 * `profile.userlogs` matching `scripts/userlog/userlogviewdata.nut` and
 * `scripts/userlog/getuserlogbattlerewardstable.nut`.
 */
import { emptyBlock, setParam, type BlkBlock, type BlkParam } from '@wto/blk';
import { appendUserLog, EULT_SESSION_RESULT } from '../profile/profile-trophies-log.ts';
import { serverTimeNow, serverTimeToUnixSeconds } from '../profile/server-time.ts';
import { REWARD_CATEGORY_SPECS, type BattleReport, type RewardCategorySpec } from './battle-report.ts';
import type { BattleSession } from './battle-session-store.ts';

export interface EarnedRpItem {
  readonly unit: string;
  readonly modification?: string;
  readonly rp: number;
  readonly excessRp?: number;
}

export interface BattleResultSummary {
  readonly win: boolean;
  readonly country: string;
  readonly wpEarned: number;
  readonly xpEarned: number;
  readonly activity: number;
  readonly slMul: number;
  readonly rpMul: number;
  readonly weaponRefillSl: number;
  readonly friendlyFirePenalty: number;
  readonly report: BattleReport;
  readonly rpItems: readonly EarnedRpItem[];
}

export function mergeEarnedRpItems(items: readonly EarnedRpItem[]): EarnedRpItem[] {
  const byKey = new Map<string, EarnedRpItem>();
  for (const item of items) {
    if (item.rp <= 0 && (item.excessRp ?? 0) <= 0) continue;
    const key = `${item.unit}\0${item.modification ?? ''}`;
    const existing = byKey.get(key);
    if (existing) {
      const mergedExcess = (existing.excessRp ?? 0) + (item.excessRp ?? 0);
      byKey.set(key, {
        unit: existing.unit,
        ...(existing.modification ? { modification: existing.modification } : {}),
        rp: existing.rp + item.rp,
        ...(mergedExcess > 0 ? { excessRp: mergedExcess } : {}),
      });
    } else {
      byKey.set(key, item);
    }
  }
  return [...byKey.values()];
}

export function appendBattleResultLog(
  profile: BlkBlock,
  session: BattleSession,
  summary: BattleResultSummary,
): void {
  const bodyParams: BlkParam[] = [
    { name: 'win', value: { type: 'bool', value: summary.win } },
    { name: 'mission', value: { type: 'string', value: session.missionName } },
    ...(session.missionLocName ? [{ name: 'locName', value: { type: 'string' as const, value: session.missionLocName } }] : []),
    { name: 'country', value: { type: 'string', value: summary.country } },
    { name: 'eventId', value: { type: 'string', value: session.modeName } },
    { name: 'wpEarned', value: { type: 'int', value: summary.wpEarned } },
    { name: 'xpEarned', value: { type: 'int', value: summary.xpEarned } },
    { name: 'activity', value: { type: 'real', value: summary.activity } },
    ...(summary.friendlyFirePenalty !== 0
      ? [{ name: 'friendlyFirePenalty', value: { type: 'int' as const, value: summary.friendlyFirePenalty } }]
      : []),
    { name: 'wtoSessionId', value: { type: 'string', value: session.sessionId } },
    { name: 'wtoSlMul', value: { type: 'real', value: summary.slMul } },
    { name: 'wtoRpMul', value: { type: 'real', value: summary.rpMul } },
  ];

  const bodyBlocks: BlkBlock[] = [buildContainerBlock(summary)];
  const aircrafts = buildAircraftsBlock(summary.report);
  if (aircrafts) bodyBlocks.push(aircrafts);
  const spare = buildSpareBlock(summary.report);
  if (spare) bodyBlocks.push(spare);
  const rpEarned = buildRpEarnedBlock(summary.rpItems);
  if (rpEarned) bodyBlocks.push(rpEarned);

  appendUserLog(profile, {
    type: EULT_SESSION_RESULT,
    timeSec: serverTimeToUnixSeconds(serverTimeNow()),
    roomId: session.roomId,
    bodyParams,
    bodyBlocks,
  });
}

function buildContainerBlock(summary: BattleResultSummary): BlkBlock {
  const container = emptyBlock('container');
  const { report, slMul, rpMul } = summary;
  if (summary.weaponRefillSl > 0) {
    setParam(container, 'wpCostWeaponRefill', { type: 'int', value: summary.weaponRefillSl });
  }
  const wpMission = scalePositive(
    Math.max(report.wpMission, report.vehicles.reduce((s, v) => s + Math.max(0, v.wpMission), 0)),
    slMul,
  );
  if (wpMission > 0) {
    setParam(container, 'wpMissionEndAward', { type: 'int', value: wpMission });
  }

  const eventLists = new Map<string, BlkBlock[]>();
  for (const spec of REWARD_CATEGORY_SPECS) {
    appendCategoryEvents(eventLists, spec, report, slMul, rpMul);
  }
  for (const [containerId, events] of eventLists) {
    if (events.length > 0) {
      container.blocks.push({ name: containerId, params: [], blocks: events });
    }
  }

  const sessionAward = buildUnitSessionAwardBlock(report);
  if (sessionAward) container.blocks.push(sessionAward);
  const skillBonus = buildSkillBonusBlock(report, rpMul);
  if (skillBonus) container.blocks.push(skillBonus);
  return container;
}

function appendCategoryEvents(
  eventLists: Map<string, BlkBlock[]>,
  spec: RewardCategorySpec,
  report: BattleReport,
  slMul: number,
  rpMul: number,
): void {
  let unitWpSum = 0;
  let unitExpSum = 0;
  let hasUnitEntries = false;
  for (const vehicle of report.vehicles) {
    const stat = vehicle.rewards[spec.category];
    if (!stat) continue;
    hasUnitEntries = true;
    const wp = scalePositive(stat.wp, slMul);
    const exp = scalePositive(stat.exp, rpMul);
    unitWpSum += stat.wp;
    unitExpSum += stat.exp;
    pushSplitEvents(eventLists, spec, vehicle.vehicle, stat.count, wp, exp);
  }
  const rootStat = report.rewards[spec.category];
  if (!rootStat) return;
  if (!hasUnitEntries) {
    const fallbackUnit = report.vehicles[0]?.vehicle ?? '';
    pushSplitEvents(
      eventLists,
      spec,
      fallbackUnit,
      rootStat.count,
      scalePositive(rootStat.wp, slMul),
      scalePositive(rootStat.exp, rpMul),
    );
    return;
  }
  const extraWp = scalePositive(rootStat.wp - unitWpSum, slMul);
  const extraExp = scalePositive(rootStat.exp - unitExpSum, rpMul);
  if (extraWp > 0 || extraExp > 0) {
    pushSplitEvents(eventLists, spec, report.vehicles[0]?.vehicle ?? '', 1, extraWp, extraExp);
  }
}

function pushSplitEvents(
  eventLists: Map<string, BlkBlock[]>,
  spec: RewardCategorySpec,
  offenderUnit: string,
  rawCount: number,
  totalWp: number,
  totalExp: number,
): void {
  if (rawCount <= 0 && totalWp <= 0 && totalExp <= 0) return;
  const count = spec.singleSummaryEvent ? 1 : Math.min(64, Math.max(1, rawCount));
  let list = eventLists.get(spec.containerId);
  if (!list) {
    list = [];
    eventLists.set(spec.containerId, list);
  }
  let prevWp = 0;
  let prevExp = 0;
  for (let i = 0; i < count; i++) {
    const nextWp = Math.round((totalWp * (i + 1)) / count);
    const nextExp = Math.round((totalExp * (i + 1)) / count);
    const ev = emptyBlock('event');
    if (offenderUnit) setParam(ev, 'offenderUnit', { type: 'string', value: offenderUnit });
    if (spec.victimUnitFileName) setParam(ev, 'victimUnitFileName', { type: 'string', value: spec.victimUnitFileName });
    setParam(ev, 'wpNoBonus', { type: 'int', value: nextWp - prevWp });
    setParam(ev, 'expNoBonus', { type: 'int', value: nextExp - prevExp });
    list.push(ev);
    prevWp = nextWp;
    prevExp = nextExp;
  }
}

function buildUnitSessionAwardBlock(report: BattleReport): BlkBlock | undefined {
  const events: BlkBlock[] = [];
  for (const v of report.vehicles) {
    const sec = Math.round(v.sessionTime > 0 ? v.sessionTime : v.battleTime);
    if (sec <= 0) continue;
    const ev = emptyBlock('event');
    setParam(ev, 'unit', { type: 'string', value: v.vehicle });
    setParam(ev, 'lifetime', { type: 'int', value: sec });
    setParam(ev, 'wpNoBonus', { type: 'int', value: 0 });
    setParam(ev, 'expNoBonus', { type: 'int', value: 0 });
    events.push(ev);
  }
  if (events.length === 0) {
    const rootSec = Math.round(report.sessionTime > 0 ? report.sessionTime : report.battleTime);
    if (rootSec <= 0) return undefined;
    const ev = emptyBlock('event');
    setParam(ev, 'lifetime', { type: 'int', value: rootSec });
    setParam(ev, 'wpNoBonus', { type: 'int', value: 0 });
    setParam(ev, 'expNoBonus', { type: 'int', value: 0 });
    events.push(ev);
  }
  return { name: 'unitSessionAward', params: [], blocks: events };
}

function buildSkillBonusBlock(report: BattleReport, rpMul: number): BlkBlock | undefined {
  const units: BlkBlock[] = [];
  for (const v of report.vehicles) {
    const exp = scalePositive(v.expSkillBonusTotal, rpMul);
    if (exp <= 0) continue;
    const uBlk = emptyBlock('unit');
    setParam(uBlk, 'unit', { type: 'string', value: v.vehicle });
    setParam(uBlk, 'bonusLevel', { type: 'int', value: Math.max(1, v.expSkillBonusLevel || report.expSkillBonusLevel) });
    setParam(uBlk, 'exp', { type: 'int', value: exp });
    units.push(uBlk);
  }
  if (units.length === 0 && report.expSkillBonusTotal > 0) {
    const exp = scalePositive(report.expSkillBonusTotal, rpMul);
    if (exp > 0) {
      const uBlk = emptyBlock('unit');
      setParam(uBlk, 'unit', { type: 'string', value: report.vehicles[0]?.vehicle ?? '' });
      setParam(uBlk, 'bonusLevel', { type: 'int', value: Math.max(1, report.expSkillBonusLevel) });
      setParam(uBlk, 'exp', { type: 'int', value: exp });
      units.push(uBlk);
    }
  }
  return units.length > 0 ? { name: 'expSkillBonus', params: [], blocks: units } : undefined;
}

function buildAircraftsBlock(report: BattleReport): BlkBlock | undefined {
  if (report.vehicles.length === 0) return undefined;
  const blk = emptyBlock('aircrafts');
  for (const v of report.vehicles) {
    setParam(blk, v.vehicle, { type: 'real', value: 1.0 });
  }
  return blk;
}

function buildSpareBlock(report: BattleReport): BlkBlock | undefined {
  const entries = Object.entries(report.usedSpares).filter(([unit, cnt]) => unit.length > 0 && cnt > 0);
  if (entries.length === 0) return undefined;
  const blk = emptyBlock('spare');
  for (const [unit, count] of entries) {
    setParam(blk, unit, { type: 'int', value: Math.trunc(count) });
  }
  return blk;
}

function buildRpEarnedBlock(items: readonly EarnedRpItem[]): BlkBlock | undefined {
  if (items.length === 0) return undefined;
  const rpEarned = emptyBlock('rpEarned');
  items.forEach((item, index) => {
    setParam(rpEarned, `aname${index}`, { type: 'string', value: item.unit });
    if (item.modification) setParam(rpEarned, `mname${index}`, { type: 'string', value: item.modification });
    setParam(rpEarned, `mrp${index}`, { type: 'int', value: item.rp });
    if (item.excessRp && item.excessRp > 0) {
      setParam(rpEarned, `merp${index}`, { type: 'int', value: item.excessRp });
    }
  });
  return rpEarned;
}

function scalePositive(base: number, mul: number): number {
  if (!Number.isFinite(base) || base <= 0) return 0;
  return Math.min(0x7fffffff, Math.max(0, Math.round(base * mul)));
}
