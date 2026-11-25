/**
 * Types, binary enum constants, and shared squadron domain constants
 *.
 */
import type { BlkBlock } from '@wto/blk';
import type { ClanKind } from '../profile/profile-clan.ts';

export const MAX_ACTIVITY_PER_PERIOD = 360;
export const MAX_CLAN_ACTIVITY = 20_000;
export const REWARD_PERIOD_DAYS = 3;
export const HISTORY_DEPTH_DAYS = 14;
export const NORMAL_CLAN_MEMBER_LIMIT = 128;
export const BATTALION_INITIAL_MEMBER_LIMIT = 10;

/** Exact `ECMR_*` role codes registered at aces.exe 0x2986a0..0x298802 (table 0x7ba87e8). */
export const ClanRole = {
  LEADER: 1,
  OFFICER: 2,
  REGULAR: 3,
  CLANADMIN: 4,
  DEPUTY: 5,
  SERGEANT: 6,
} as const;

export type ClanRoleCode = (typeof ClanRole)[keyof typeof ClanRole];

export function roleNameOf(role: number): string {
  switch (role) {
    case ClanRole.LEADER:
      return 'LEADER';
    case ClanRole.DEPUTY:
      return 'DEPUTY';
    case ClanRole.OFFICER:
      return 'OFFICER';
    case ClanRole.SERGEANT:
      return 'SERGEANT';
    default:
      return 'REGULAR';
  }
}

export function roleCodeFromString(name: string): number | undefined {
  switch (name.trim().toUpperCase()) {
    case 'LEADER':
      return ClanRole.LEADER;
    case 'DEPUTY':
      return ClanRole.DEPUTY;
    case 'OFFICER':
      return ClanRole.OFFICER;
    case 'SERGEANT':
      return ClanRole.SERGEANT;
    case 'REGULAR':
      return ClanRole.REGULAR;
    default:
      return undefined;
  }
}

/** Whether a non-leader member role is valid for the given squadron type (0x2986a0 table). */
export function isAssignableClanRole(clanType: ClanKind, role: number): boolean {
  if (clanType === 'battalion') {
    return role === ClanRole.OFFICER || role === ClanRole.REGULAR;
  }
  return role === ClanRole.DEPUTY
    || role === ClanRole.OFFICER
    || role === ClanRole.SERGEANT
    || role === ClanRole.REGULAR;
}

export function totalPeriodActivityOf(clan: ClanRecord): number {
  const sum = clan.members.reduce((acc, m) => acc + m.curActivity, 0);
  return Math.min(MAX_CLAN_ACTIVITY * 5, sum * 10);
}

export interface ClanStats {
  readonly dr_era5_arc: number;
  readonly dr_era5_hist: number;
  readonly dr_era5_sim: number;
  readonly akills_arc: number;
  readonly akills_hist: number;
  readonly akills_sim: number;
  readonly gkills_arc: number;
  readonly gkills_hist: number;
  readonly gkills_sim: number;
  readonly deaths_arc: number;
  readonly deaths_hist: number;
  readonly deaths_sim: number;
  readonly ftime_arc: number;
  readonly ftime_hist: number;
  readonly ftime_sim: number;
}

export interface ClanActivityPeriodEntry {
  readonly day: number;
  readonly activity: number;
  readonly exp: number;
}

export interface ClanMemberRecord {
  readonly uid: string;
  readonly nick: string;
  readonly role: number;
  readonly joinDateSec: number;
  readonly isNpc?: boolean;
  readonly npcTitle?: string;
  readonly npcPilotIcon?: string;
  readonly npcFrame?: string;
  readonly npcShowcaseUnit?: string;
  readonly curActivity: number;
  readonly totalActivity: number;
  readonly earnedSquadronExp: number;
  readonly ratingArc: number;
  readonly ratingHist: number;
  readonly ratingSim: number;
  readonly periods: readonly ClanActivityPeriodEntry[];
}

export interface ClanCandidateRecord {
  readonly uid: string;
  readonly nick: string;
  readonly comment: string;
  readonly dateSec: number;
}

export interface ClanBlacklistEntry {
  readonly uid: string;
  readonly nick: string;
  readonly initiatorUid: string;
  readonly initiatorNick: string;
  readonly comments: string;
  readonly dateSec: number;
}

export interface ClanLogEntry {
  readonly id: number;
  readonly ev: 'create' | 'info' | 'upgrade' | 'add' | 'rem' | 'role' | 'upgrade_members' | 'reject_candidate' | 'add_to_blacklist' | 'remove_from_blacklist';
  readonly timeSec: number;
  readonly uId: string;
  readonly uN: string;
  readonly uid?: string;
  readonly nick?: string;
  readonly role?: string;
  readonly old?: string;
  readonly new?: string;
  readonly name?: string;
  readonly type?: string;
  readonly tag?: string;
  readonly desc?: string;
  readonly slogan?: string;
  readonly region?: string;
  readonly announcement?: string;
  readonly status?: string;
  readonly comments?: string;
}

export interface ClanBestReward {
  readonly seasonName: string;
  readonly title: string;
}

export interface ClanRecord {
  id: string;
  name: string;
  tag: string;
  lastPaidTag: string;
  type: ClanKind;
  slogan: string;
  desc: string;
  announcement: string;
  region: string;
  status: 'open' | 'closed';
  autoaccept: boolean;
  mlimit: number;
  mspent: number;
  cdateSec: number;
  changedByUid: string;
  changedByNick: string;
  changedTimeSec: number;
  regionLastUpdatedSec: number;
  stats: ClanStats;
  members: ClanMemberRecord[];
  candidates: ClanCandidateRecord[];
  blacklist: ClanBlacklistEntry[];
  logs: ClanLogEntry[];
  bestRewards: ClanBestReward[];
  membershipReqBlk?: BlkBlock;
}
