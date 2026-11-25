/**
 * Squadron lifecycle rules: creation, info editing, upgrading from training battalion to
 * full squadron, member-limit expansion, and disbanding.
 */
import type { BlkBlock } from '@wto/blk';
import type { Account } from '../accounts/account-store.ts';
import type { ClanEconomy } from '../game-data/datasets/clan-economy.ts';
import type { ClanKind } from '../profile/profile-clan.ts';
import { canAfford, pay, type Price } from '../profile/profile-currency.ts';
import { ACCEPTED, refused, type RuleOutcome } from '../research/rule-outcome.ts';
import { appendClanLog, clearCandidateEverywhere, hasClanManageRight } from './clan-membership.ts';
import { buildDefaultPeriods } from './clan-seeds.ts';
import { ClanRole, type ClanMemberRecord, type ClanRecord } from './clan-types.ts';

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
  return tag.replace(/^[\[\-\.\=\^\*]+|[\]\-\.\=\^\*]+$/g, '');
}

export function createClanInState(
  state: StoredClansState,
  profile: BlkBlock,
  account: Account,
  economy: ClanEconomy,
  input: CreateClanInput,
  nowSec: number,
): RuleOutcome {
  if (state.clans.some((c) => c.members.some((m) => m.uid === account.userId))) return refused('NOT_AVAILABLE');
  const name = input.name.trim();
  const tag = input.tag.trim();
  if (!name || !tag) return refused('BAD_PARAMS');

  const coreTag = stripClanDecorators(tag).toLowerCase();
  if (state.clans.some((c) => c.name.toLowerCase() === name.toLowerCase() || stripClanDecorators(c.tag).toLowerCase() === coreTag)) {
    return refused('NOT_AVAILABLE');
  }

  const expectedPrice: Price = input.type === 'battalion'
    ? { silverLions: economy.battalionCreateSilver, goldenEagles: economy.battalionCreateGold }
    : { silverLions: economy.normalCreateSilver, goldenEagles: economy.normalCreateGold };

  if (input.offered.silverLions !== expectedPrice.silverLions || input.offered.goldenEagles !== expectedPrice.goldenEagles) {
    return refused('PRICE_CHANGED');
  }
  if (!canAfford(profile, expectedPrice)) return refused('NOT_ENOUGH_MONEY');

  clearCandidateEverywhere(state.clans, account.userId);
  pay(profile, expectedPrice);

  const id = String(state.nextClanId++);
  const created = buildCreatedClanRecord(id, account, name, tag, input, nowSec);
  state.clans.unshift(created);
  return ACCEPTED;
}

export function editClanInfoInState(
  clan: ClanRecord | undefined,
  profile: BlkBlock,
  account: Account,
  economy: ClanEconomy,
  changes: ClanInfoChanges,
  nowSec: number,
): RuleOutcome {
  if (!clan || !hasClanManageRight(clan, account.userId)) return refused('NOT_AVAILABLE');

  if (clan.type === 'battalion') {
    const isNameChanged = changes.name !== undefined && changes.name !== clan.name;
    const isCoreTagChanged = changes.tag !== undefined && stripClanDecorators(changes.tag) !== stripClanDecorators(clan.tag);
    if (isNameChanged || isCoreTagChanged) {
      const editCost: Price = { silverLions: economy.battalionPrimaryEditSilver, goldenEagles: economy.battalionPrimaryEditGold };
      if (!canAfford(profile, editCost)) return refused('NOT_ENOUGH_MONEY');
      pay(profile, editCost);
    }
  }

  if (changes.name !== undefined && changes.name.trim()) clan.name = changes.name.trim();
  if (changes.tag !== undefined && changes.tag.trim()) {
    clan.tag = changes.tag.trim();
    clan.lastPaidTag = clan.tag;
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
    ev: 'info',
    timeSec: nowSec,
    uId: account.userId,
    uN: account.nick,
    name: clan.name,
    tag: clan.tag,
    desc: clan.desc,
    slogan: clan.slogan,
    region: clan.region,
    announcement: clan.announcement,
    status: clan.status,
  });
  return ACCEPTED;
}

export function upgradeClanToNormalInState(
  clan: ClanRecord | undefined,
  profile: BlkBlock,
  account: Account,
  economy: ClanEconomy,
  input: { readonly tag: string; readonly desc: string; readonly announcement: string },
  nowSec: number,
): RuleOutcome {
  if (!clan || clan.type !== 'battalion' || !hasClanManageRight(clan, account.userId)) return refused('NOT_AVAILABLE');

  const goldCost = Math.max(0, economy.upgradeBattalionToNormalGold - clan.mspent);
  const price: Price = { silverLions: economy.upgradeBattalionToNormalSilver, goldenEagles: goldCost };
  if (!canAfford(profile, price)) return refused('NOT_ENOUGH_MONEY');

  pay(profile, price);
  clan.type = 'normal';
  clan.mlimit = 128;
  if (input.tag.trim()) {
    clan.tag = input.tag.trim();
    clan.lastPaidTag = clan.tag;
  }
  clan.desc = input.desc;
  clan.announcement = input.announcement;
  clan.changedByUid = account.userId;
  clan.changedByNick = account.nick;
  clan.changedTimeSec = nowSec;

  appendClanLog(clan, {
    ev: 'upgrade',
    timeSec: nowSec,
    uId: account.userId,
    uN: account.nick,
    type: 'normal',
    tag: clan.tag,
    desc: clan.desc,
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
    ev: 'upgrade_members',
    timeSec: nowSec,
    uId: account.userId,
    uN: account.nick,
    old: String(oldLimit),
    new: String(clan.mlimit),
  });
  return ACCEPTED;
}

function buildCreatedClanRecord(
  id: string,
  account: Account,
  name: string,
  tag: string,
  input: CreateClanInput,
  nowSec: number,
): ClanRecord {
  const periods = buildDefaultPeriods(Math.floor(nowSec / 86400), 360);
  const leaderMember: ClanMemberRecord = {
    uid: account.userId,
    nick: account.nick,
    role: ClanRole.LEADER,
    joinDateSec: nowSec,
    curActivity: 360,
    totalActivity: periods.reduce((s, p) => s + p.activity, 0),
    earnedSquadronExp: periods.reduce((s, p) => s + p.exp, 0),
    ratingArc: 1500,
    ratingHist: 1500,
    ratingSim: 1500,
    periods,
  };
  const desc = input.type === 'normal' ? input.desc : '';
  return {
    id,
    name,
    tag,
    lastPaidTag: tag,
    type: input.type,
    slogan: input.slogan,
    desc,
    announcement: input.announcement,
    region: input.region,
    status: 'open',
    autoaccept: true,
    mlimit: input.type === 'battalion' ? 10 : 128,
    mspent: 0,
    cdateSec: nowSec,
    changedByUid: account.userId,
    changedByNick: account.nick,
    changedTimeSec: nowSec,
    regionLastUpdatedSec: input.region ? nowSec : 0,
    stats: {
      dr_era5_arc: 1500, dr_era5_hist: 1500, dr_era5_sim: 1500,
      akills_arc: 0, akills_hist: 0, akills_sim: 0,
      gkills_arc: 0, gkills_hist: 0, gkills_sim: 0,
      deaths_arc: 0, deaths_hist: 0, deaths_sim: 0,
      ftime_arc: 0, ftime_hist: 0, ftime_sim: 0,
    },
    members: [leaderMember],
    candidates: [],
    blacklist: [],
    logs: [{
      id: 1,
      ev: 'create',
      timeSec: nowSec,
      uId: account.userId,
      uN: account.nick,
      name,
      type: input.type,
      tag,
      desc,
      slogan: input.slogan,
      region: input.region,
      announcement: input.announcement,
    }],
    bestRewards: [],
  };
}
