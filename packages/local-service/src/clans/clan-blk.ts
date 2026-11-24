/**
 * DataBlock serializers for squadron (clan) char actions:
 * - `cln_clan_get`                  full clan info (`clanInfoTable.nut` + `0xeb9f60`)
 * - `cln_clan_get_leaderboard` /
 *   `cln_clan_find_by_prefix`       leaderboard / search rows (`clansModalHandler.nut`)
 * - `cln_clans_list_get_short_info` short info blocks (`clanInfo.nut`)
 * - `cln_clan_get_log`              paginated clan event log (`clanRequests.nut`)
 */
import type { BlkBlock, BlkParam } from '@wto/blk';
import type { ClanLogEntry, ClanMemberRecord, ClanRecord } from './clan-types.ts';

export const MAX_ACTIVITY_PER_PERIOD = 360;
export const MAX_CLAN_ACTIVITY = 20000;
export const REWARD_PERIOD_DAYS = 3;
export const HISTORY_DEPTH_DAYS = 14;

export function totalPeriodActivityOf(clan: ClanRecord): number {
  const sum = clan.members.reduce((acc, m) => acc + m.curActivity, 0);
  return Math.min(MAX_CLAN_ACTIVITY * 5, sum * 10);
}

export function toClanInfoBlk(clan: ClanRecord, nowSec = Math.floor(Date.now() / 1000)): BlkBlock {
  const todayDay = Math.floor(nowSec / 86400);
  const astat = buildAstatBlock(clan);

  const memberBlocks: BlkBlock[] = clan.members.map((m) => ({
    name: 'members',
    params: [
      str('uid', m.uid),
      str('nick', m.nick),
      int('role', m.role),
      int('date', m.joinDateSec),
    ],
    blocks: [],
  }));

  const memberRatingsBlock: BlkBlock = {
    name: 'member_ratings',
    params: [],
    blocks: clan.members.map((m) => ({
      name: m.uid,
      params: [
        int('dr_era5_arc', m.ratingArc),
        int('dr_era5_hist', m.ratingHist),
        int('dr_era5_sim', m.ratingSim),
      ],
      blocks: [],
    })),
  };

  const activityBlock: BlkBlock = {
    name: 'activity',
    params: [],
    blocks: clan.members.map((m) => buildMemberActivityBlock(m, todayDay)),
  };

  const candidateBlocks: BlkBlock[] = clan.candidates.map((c) => ({
    name: 'candidates',
    params: [
      str('uid', c.uid),
      str('nick', c.nick),
      str('comment', c.comment),
      int('date', c.dateSec),
    ],
    blocks: [],
  }));

  const blacklistBlocks: BlkBlock[] = clan.blacklist.map((b) => ({
    name: 'blacklist',
    params: [
      str('uid', b.uid),
      str('nick', b.nick),
      str('initiator_uid', b.initiatorUid),
      str('initiator_nick', b.initiatorNick),
      str('comments', b.comments),
      int('date', b.dateSec),
    ],
    blocks: [],
  }));

  const bestRewardBlocks: BlkBlock[] = clan.bestRewards.map((r) => ({
    name: 'clanBestRewards',
    params: [str('seasonName', r.seasonName), str('title', r.title)],
    blocks: [],
  }));

  const membershipReq = clan.membershipReqBlk
    ? { ...structuredClone(clan.membershipReqBlk), name: 'membership_req' }
    : { name: 'membership_req', params: [], blocks: [] };

  return {
    name: '',
    params: [
      str('_id', clan.id),
      str('name', clan.name),
      str('tag', clan.tag),
      str('lastPaidTag', clan.lastPaidTag),
      str('slogan', clan.slogan),
      str('desc', clan.desc),
      str('region', clan.region),
      str('announcement', clan.announcement),
      int('cdate', clan.cdateSec),
      str('status', clan.status),
      int('mlimit', clan.mlimit),
      str('changed_by_nick', clan.changedByNick),
      str('changed_by_uid', clan.changedByUid),
      int('changed_time', clan.changedTimeSec),
      int('mspent', clan.mspent),
      int('region_last_updated', clan.regionLastUpdatedSec),
      str('type', clan.type),
      bool('autoaccept', clan.autoaccept),
      int('maxActivityPerPeriod', MAX_ACTIVITY_PER_PERIOD),
      int('maxClanActivity', MAX_CLAN_ACTIVITY),
      int('rewardPeriodDays', REWARD_PERIOD_DAYS),
      bool('expRewardEnabled', true),
      int('historyDepth', HISTORY_DEPTH_DAYS),
      int('nextRewardDayId', todayDay + REWARD_PERIOD_DAYS),
    ],
    blocks: [
      astat,
      membershipReq,
      ...memberBlocks,
      memberRatingsBlock,
      activityBlock,
      ...candidateBlocks,
      ...blacklistBlocks,
      ...bestRewardBlocks,
    ],
  };
}

export function toClanLeaderboardRowBlk(clan: ClanRecord, pos: number): BlkBlock {
  const periodAct = totalPeriodActivityOf(clan);
  const astat = buildAstatBlock(clan);
  const membershipReq = clan.membershipReqBlk
    ? { ...structuredClone(clan.membershipReqBlk), name: 'membership_req' }
    : { name: 'membership_req', params: [], blocks: [] };

  return {
    name: 'clan',
    params: [
      str('_id', clan.id),
      str('name', clan.name),
      str('tag', clan.tag),
      str('slogan', clan.slogan),
      str('desc', clan.desc),
      str('region', clan.region),
      str('type', clan.type),
      str('status', clan.status),
      bool('autoaccept', clan.autoaccept),
      int('mlimit', clan.mlimit),
      int('members_cnt', clan.members.length),
      int('pos', pos),
      int('activity', periodAct),
      int('clan_activity_by_periods', periodAct),
      int('dr_era5_arc', clan.stats.dr_era5_arc),
      int('dr_era5_hist', clan.stats.dr_era5_hist),
      int('dr_era5_sim', clan.stats.dr_era5_sim),
      int('akills_arc', clan.stats.akills_arc),
      int('akills_hist', clan.stats.akills_hist),
      int('akills_sim', clan.stats.akills_sim),
      int('gkills_arc', clan.stats.gkills_arc),
      int('gkills_hist', clan.stats.gkills_hist),
      int('gkills_sim', clan.stats.gkills_sim),
      int('deaths_arc', clan.stats.deaths_arc),
      int('deaths_hist', clan.stats.deaths_hist),
      int('deaths_sim', clan.stats.deaths_sim),
      int('ftime_arc', clan.stats.ftime_arc),
      int('ftime_hist', clan.stats.ftime_hist),
      int('ftime_sim', clan.stats.ftime_sim),
    ],
    blocks: [astat, membershipReq],
  };
}

export function toClanShortInfoBlk(clan: ClanRecord): BlkBlock {
  return {
    name: clan.id,
    params: [
      str('_id', clan.id),
      str('name', clan.name),
      str('tag', clan.tag),
      str('type', clan.type),
      str('slogan', clan.slogan),
      str('region', clan.region),
      str('status', clan.status),
      int('mlimit', clan.mlimit),
      int('members_cnt', clan.members.length),
    ],
    blocks: [buildAstatBlock(clan)],
  };
}

export function toClanLogBlk(
  clan: ClanRecord,
  count: number,
  eventsFilter?: string,
  lastMark?: string,
): BlkBlock {
  const allowedEvents = eventsFilter
    ? new Set(eventsFilter.split(';').map((s) => s.trim()).filter(Boolean))
    : undefined;
  const maxId = lastMark && /^\d+$/.test(lastMark) ? Number(lastMark) : Number.MAX_SAFE_INTEGER;

  const sorted = [...clan.logs]
    .filter((entry) => entry.id < maxId && (!allowedEvents || allowedEvents.has(entry.ev)))
    .sort((a, b) => b.id - a.id);

  const page = sorted.slice(0, Math.max(1, count));
  const nextMark = sorted.length > page.length ? String(page[page.length - 1]!.id) : '';

  const params: BlkParam[] = [];
  if (nextMark) params.push(str('lastMark', nextMark));

  return {
    name: '',
    params,
    blocks: page.map(logEntryToBlk),
  };
}

function logEntryToBlk(entry: ClanLogEntry): BlkBlock {
  const params: BlkParam[] = [
    str('ev', entry.ev),
    int('time', entry.timeSec),
    str('uId', entry.uId),
    str('uN', entry.uN),
  ];
  if (entry.uid !== undefined) params.push(str('uid', entry.uid));
  if (entry.nick !== undefined) params.push(str('nick', entry.nick));
  if (entry.role !== undefined) params.push(str('role', entry.role));
  if (entry.old !== undefined) params.push(str('old', entry.old));
  if (entry.new !== undefined) params.push(str('new', entry.new));
  if (entry.name !== undefined) params.push(str('name', entry.name));
  if (entry.type !== undefined) params.push(str('type', entry.type));
  if (entry.tag !== undefined) params.push(str('tag', entry.tag));
  if (entry.desc !== undefined) params.push(str('desc', entry.desc));
  if (entry.slogan !== undefined) params.push(str('slogan', entry.slogan));
  if (entry.region !== undefined) params.push(str('region', entry.region));
  if (entry.announcement !== undefined) params.push(str('announcement', entry.announcement));
  if (entry.status !== undefined) params.push(str('status', entry.status));
  if (entry.comments !== undefined) params.push(str('comments', entry.comments));
  return { name: 'log', params, blocks: [] };
}

function buildAstatBlock(clan: ClanRecord): BlkBlock {
  const periodAct = totalPeriodActivityOf(clan);
  return {
    name: 'astat',
    params: [
      int('activity', periodAct),
      int('clan_activity_by_periods', periodAct),
      int('dr_era5_arc', clan.stats.dr_era5_arc),
      int('dr_era5_hist', clan.stats.dr_era5_hist),
      int('dr_era5_sim', clan.stats.dr_era5_sim),
      int('akills_arc', clan.stats.akills_arc),
      int('akills_hist', clan.stats.akills_hist),
      int('akills_sim', clan.stats.akills_sim),
      int('gkills_arc', clan.stats.gkills_arc),
      int('gkills_hist', clan.stats.gkills_hist),
      int('gkills_sim', clan.stats.gkills_sim),
      int('deaths_arc', clan.stats.deaths_arc),
      int('deaths_hist', clan.stats.deaths_hist),
      int('deaths_sim', clan.stats.deaths_sim),
      int('ftime_arc', clan.stats.ftime_arc),
      int('ftime_hist', clan.stats.ftime_hist),
      int('ftime_sim', clan.stats.ftime_sim),
    ],
    blocks: [],
  };
}

function buildMemberActivityBlock(member: ClanMemberRecord, todayDay: number): BlkBlock {
  const periods = member.periods.length > 0
    ? member.periods
    : [{ day: todayDay, activity: member.curActivity, exp: 20000 }];

  const historyParams: BlkParam[] = periods.map((p) => int(String(p.day), p.activity));
  const expActivityBlocks: BlkBlock[] = periods.map((p) => ({
    name: String(p.day),
    params: [
      int('activity', p.activity),
      int('exp', p.exp),
      int('expRewardBase', p.exp),
      int('expBoost', 0),
    ],
    blocks: [],
  }));

  return {
    name: member.uid,
    params: [
      int('cur', member.curActivity),
      int('total', member.totalActivity),
      int('activity', member.curActivity),
      int('exp', member.earnedSquadronExp),
    ],
    blocks: [
      { name: 'history', params: historyParams, blocks: [] },
      { name: 'expActivity', params: [], blocks: expActivityBlocks },
    ],
  };
}

function str(name: string, value: string): BlkParam {
  return { name, value: { type: 'string', value } };
}

function int(name: string, value: number): BlkParam {
  return { name, value: { type: 'int', value: Math.trunc(value) } };
}

function bool(name: string, value: boolean): BlkParam {
  return { name, value: { type: 'bool', value } };
}
