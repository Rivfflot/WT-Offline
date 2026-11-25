/**
 * Squadron lifecycle rules: creation, info editing, upgrading from training battalion to
 * full squadron, member-limit expansion, requirements, and disbanding.
 */
import type { BlkBlock } from '@wto/blk';
import type { Account } from '../accounts/account-store.ts';
import type { ClanEconomy } from '../game-data/datasets/clan-economy.ts';
import type { ClanKind } from '../profile/profile-clan.ts';
import { canAfford, pay, type Price } from '../profile/profile-currency.ts';
import { ACCEPTED, refused, type RuleOutcome } from '../research/rule-outcome.ts';
import { appendClanLog, clearCandidateEverywhere, hasClanManageRight } from './clan-membership.ts';
import { buildDefaultPeriods } from './clan-seeds.ts';
import type { ClanTuning } from './clan-tuning.ts';
import {
  ClanRole,
  type ClanMemberRecord,
  type ClanRecord,
} from './clan-types.ts';

export interface StoredClansState {
  nextClanId: number;
  clans: ClanRecord[];
}

export interface CreateClanInput {
  readonly name: string;
  readonly tag: string;
  readonly slogan: string;
  readonly region: string;
  readonly desc: string;
  readonly announcement: string;
  readonly type: ClanKind;
  readonly offered: Price;
}

export interface ClanInfoChanges {
  readonly name?: string | undefined;
  readonly tag?: string | undefined;
  readonly desc?: string | undefined;
  readonly slogan?: string | undefined;
  readonly announcement?: string | undefined;
  readonly region?: string | undefined;
  readonly status?: 'open' | 'closed' | undefined;
}

export function stripClanDecorators(tag: string): string {
  return tag.replace(/^[^\p{L}\p{N}_]+|[^\p{L}\p{N}_]+$/gu, '');
}

export function createClanInState(
  state: StoredClansState,
  profile: BlkBlock,
  account: Account,
  economy: ClanEconomy,
  tuning: ClanTuning,
  input: CreateClanInput,
  nowSec: number,
): RuleOutcome {
  if (state.clans.some((c) => c.members.some((m) => m.uid === account.userId))) return refused('NOT_AVAILABLE');
  const name = input.name.trim();
  const tag = input.tag.trim();
  if (!name || !tag || !stripClanDecorators(tag)) return refused('BAD_PARAMS');
  if (hasConflictingClan(state.clans, undefined, name, tag)) return refused('NOT_AVAILABLE');

  const expectedPrice: Price = input.type === 'battalion'
    ? { silverLions: economy.battalionCreateSilver, goldenEagles: economy.battalionCreateGold }
    : { silverLions: economy.normalCreateSilver, goldenEagles: economy.normalCreateGold };

  if (input.offered.silverLions !== expectedPrice.silverLions || input.offered.goldenEagles !== expectedPrice.goldenEagles) {
    return refused('PRICE_CHANGED');
  }
  if (!canAfford(profile, expectedPrice)) return refused('NOT_ENOUGH_MONEY');

  clearCandidateEverywhere(state.clans, account.userId);
  pay(profile, expectedPrice);
  state.clans.unshift(buildCreatedClanRecord(String(state.nextClanId++), account, name, tag, input, nowSec, tuning));
  return ACCEPTED;
}

export function editClanInfoInState(
  clans: readonly ClanRecord[],
  clan: ClanRecord | undefined,
  profile: BlkBlock,
  account: Account,
  economy: ClanEconomy,
  changes: ClanInfoChanges,
  nowSec: number,
): RuleOutcome {
  if (!clan || !hasClanManageRight(clan, account.userId)) return refused('NOT_AVAILABLE');

  const nextName = changes.name !== undefined && changes.name.trim() ? changes.name.trim() : clan.name;
  const nextTag = changes.tag !== undefined && changes.tag.trim() ? changes.tag.trim() : clan.tag;
  if (!stripClanDecorators(nextTag)) return refused('BAD_PARAMS');
  if (hasConflictingClan(clans, clan.id, nextName, nextTag)) return refused('NOT_AVAILABLE');

  const editPrice = computeInfoEditPrice(clan, economy, nextName, nextTag, changes);
  if (!canAfford(profile, editPrice)) return refused('NOT_ENOUGH_MONEY');
  pay(profile, editPrice);

  applyInfoFieldUpdates(clan, account, nextName, nextTag, changes, nowSec);
  return ACCEPTED;
}

export function upgradeClanToNormalInState(
  clans: readonly ClanRecord[],
  clan: ClanRecord | undefined,
  profile: BlkBlock,
  account: Account,
  economy: ClanEconomy,
  tuning: ClanTuning,
  input: { readonly tag: string; readonly desc: string; readonly announcement: string },
  nowSec: number,
): RuleOutcome {
  if (!clan || clan.type !== 'battalion' || !hasClanManageRight(clan, account.userId)) return refused('NOT_AVAILABLE');
  const nextTag = input.tag.trim() || clan.tag;
  if (!stripClanDecorators(nextTag) || hasConflictingClan(clans, clan.id, clan.name, nextTag)) {
    return refused('NOT_AVAILABLE');
  }

  const goldCost = Math.max(0, economy.upgradeBattalionToNormalGold - clan.mspent);
  const price: Price = { silverLions: economy.upgradeBattalionToNormalSilver, goldenEagles: goldCost };
  if (!canAfford(profile, price)) return refused('NOT_ENOUGH_MONEY');

  pay(profile, price);
  clan.type = 'normal';
  clan.mlimit = tuning.memberLimits.normal;
  clan.tag = nextTag;
  clan.lastPaidTag = nextTag;
  clan.desc = input.desc;
  clan.announcement = input.announcement;
  clan.changedByUid = account.userId;
  clan.changedByNick = account.nick;
  clan.changedTimeSec = nowSec;

  appendClanLog(clan, {
    ev: 'upgrade', timeSec: nowSec, uId: account.userId, uN: account.nick,
    type: 'normal', tag: clan.tag, desc: clan.desc,
  });
  return ACCEPTED;
}

export function upgradeMembersLimitInState(
  clan: ClanRecord | undefined,
  profile: BlkBlock,
  account: Account,
  economy: ClanEconomy,
  nowSec: number,
): RuleOutcome {
  if (!clan || clan.type !== 'battalion' || !hasClanManageRight(clan, account.userId)) return refused('NOT_AVAILABLE');
  if (clan.mlimit >= economy.battalionMembersUpgradeLimit) return refused('NOT_AVAILABLE');

  const price: Price = { silverLions: 0, goldenEagles: economy.battalionMembersUpgradeGold };
  if (!canAfford(profile, price)) return refused('NOT_ENOUGH_MONEY');

  const oldLimit = clan.mlimit;
  pay(profile, price);
  clan.mlimit = Math.min(economy.battalionMembersUpgradeLimit, clan.mlimit + economy.battalionMembersUpgradeStep);
  clan.mspent += economy.battalionMembersUpgradeGold;

  appendClanLog(clan, {
    ev: 'upgrade_members', timeSec: nowSec, uId: account.userId, uN: account.nick,
    old: String(oldLimit), new: String(clan.mlimit),
  });
  return ACCEPTED;
}

export function disbandClanInState(state: StoredClansState, clan: ClanRecord | undefined, account: Account): RuleOutcome {
  const role = clan?.members.find((m) => m.uid === account.userId)?.role;
  if (!clan || (role !== ClanRole.LEADER && role !== ClanRole.CLANADMIN)) return refused('NOT_AVAILABLE');
  state.clans = state.clans.filter((c) => c.id !== clan.id);
  return ACCEPTED;
}

function hasConflictingClan(clans: readonly ClanRecord[], excludeId: string | undefined, name: string, tag: string): boolean {
  const lowerName = name.toLowerCase();
  const coreTag = stripClanDecorators(tag).toLowerCase();
  return clans.some((c) => c.id !== excludeId && (c.name.toLowerCase() === lowerName || stripClanDecorators(c.tag).toLowerCase() === coreTag));
}

function computeInfoEditPrice(
  clan: ClanRecord,
  economy: ClanEconomy,
  nextName: string,
  nextTag: string,
  changes: ClanInfoChanges,
): Price {
  const nameChanged = nextName !== clan.name;
  const coreTagChanged = stripClanDecorators(nextTag) !== stripClanDecorators(clan.tag);
  const paidDecorChanged = nextTag !== clan.tag && nextTag !== clan.lastPaidTag && !isFreeDecorator(clan.type, nextTag, economy);
  const primaryChanged = nameChanged || coreTagChanged || paidDecorChanged;
  const secondaryChanged = (changes.desc !== undefined && changes.desc !== clan.desc)
    || (changes.slogan !== undefined && changes.slogan !== clan.slogan)
    || (changes.announcement !== undefined && changes.announcement !== clan.announcement)
    || (changes.region !== undefined && changes.region !== clan.region);

  const primaryGold = clan.type === 'battalion' ? economy.battalionPrimaryEditGold : economy.normalPrimaryEditGold;
  const primarySilver = clan.type === 'battalion' ? economy.battalionPrimaryEditSilver : economy.normalPrimaryEditSilver;
  const secondaryGold = clan.type === 'battalion' ? economy.battalionSecondaryEditGold : economy.normalSecondaryEditGold;
  const secondarySilver = clan.type === 'battalion' ? economy.battalionSecondaryEditSilver : economy.normalSecondaryEditSilver;

  return {
    silverLions: (primaryChanged ? primarySilver : 0) + (!primaryChanged && secondaryChanged ? secondarySilver : 0),
    goldenEagles: (primaryChanged ? primaryGold : 0) + (!primaryChanged && secondaryChanged ? secondaryGold : 0),
  };
}

function isFreeDecorator(clanType: ClanKind, tag: string, economy: ClanEconomy): boolean {
  const freeList = clanType === 'battalion' ? economy.battalionFreeDecorators : economy.normalFreeDecorators;
  return freeList.some((decor) => {
    const half = Math.floor(decor.length / 2);
    const start = decor.slice(0, half);
    const end = decor.slice(half);
    return tag.startsWith(start) && tag.endsWith(end);
  });
}

function applyInfoFieldUpdates(
  clan: ClanRecord,
  account: Account,
  nextName: string,
  nextTag: string,
  changes: ClanInfoChanges,
  nowSec: number,
): void {
  clan.name = nextName;
  if (nextTag !== clan.tag) {
    clan.tag = nextTag;
    clan.lastPaidTag = nextTag;
  }
  if (changes.desc !== undefined) clan.desc = changes.desc;
  if (changes.slogan !== undefined) clan.slogan = changes.slogan;
  if (changes.announcement !== undefined) clan.announcement = changes.announcement;
  if (changes.region !== undefined && changes.region !== clan.region) {
    clan.region = changes.region;
    clan.regionLastUpdatedSec = nowSec;
  }
  if (changes.status !== undefined) clan.status = changes.status;
  clan.changedByUid = account.userId;
  clan.changedByNick = account.nick;
  clan.changedTimeSec = nowSec;
  appendClanLog(clan, {
    ev: 'info', timeSec: nowSec, uId: account.userId, uN: account.nick,
    name: clan.name, tag: clan.tag, desc: clan.desc, slogan: clan.slogan,
    region: clan.region, announcement: clan.announcement, status: clan.status,
  });
}

function buildCreatedClanRecord(
  id: string,
  account: Account,
  name: string,
  tag: string,
  input: CreateClanInput,
  nowSec: number,
  tuning: ClanTuning,
): ClanRecord {
  const periods = buildDefaultPeriods(Math.floor(nowSec / 86400), tuning);
  const leader: ClanMemberRecord = {
    uid: account.userId,
    nick: account.nick,
    role: ClanRole.LEADER,
    joinDateSec: nowSec,
    curActivity: tuning.activity.maxPerPeriod,
    totalActivity: periods.reduce((s, p) => s + p.activity, 0),
    earnedSquadronExp: periods.reduce((s, p) => s + p.exp, 0),
    ratingArc: tuning.playerRating.founder.arc,
    ratingHist: tuning.playerRating.founder.hist,
    ratingSim: tuning.playerRating.founder.sim,
    periods,
  };
  const desc = input.type === 'normal' ? input.desc : '';
  return {
    id, name, tag, lastPaidTag: tag, type: input.type,
    slogan: input.slogan, desc, announcement: input.announcement, region: input.region,
    status: 'open', autoaccept: true,
    mlimit: input.type === 'battalion' ? tuning.memberLimits.battalionInitial : tuning.memberLimits.normal,
    mspent: 0, cdateSec: nowSec,
    changedByUid: account.userId, changedByNick: account.nick, changedTimeSec: nowSec,
    regionLastUpdatedSec: input.region ? nowSec : 0,
    stats: {
      dr_era5_arc: 1500, dr_era5_hist: 1500, dr_era5_sim: 1500,
      akills_arc: 0, akills_hist: 0, akills_sim: 0,
      gkills_arc: 0, gkills_hist: 0, gkills_sim: 0,
      deaths_arc: 0, deaths_hist: 0, deaths_sim: 0,
      ftime_arc: 0, ftime_hist: 0, ftime_sim: 0,
    },
    members: [leader],
    candidates: [],
    blacklist: [],
    logs: [{
      id: 1, ev: 'create', timeSec: nowSec, uId: account.userId, uN: account.nick,
      name, type: input.type, tag, desc, slogan: input.slogan, region: input.region, announcement: input.announcement,
    }],
    bestRewards: [],
  };
}
