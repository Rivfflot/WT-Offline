/**
 * Persistent local squadron (clan) directory & state store (`<data>/clans.json`),
 * backing search, leaderboards, creation, membership, roles, activity, and logs
 * (implementation notes; implementation notes section I).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BlkBlock } from '@wto/blk';
import type { Account } from '../accounts/account-store.ts';
import type { ClanEconomy } from '../game-data/datasets/clan-economy.ts';
import { canAfford, pay, type Price } from '../profile/profile-currency.ts';
import {
  clanMembershipOf,
  clearClanMembership,
  setClanMembership,
  setPendingClanRequest,
  syncStoredClanEarnedExp,
  type ClanKind,
} from '../profile/profile-clan.ts';
import { ACCEPTED, refused, type RuleOutcome } from '../research/rule-outcome.ts';
import { writeFileAtomic } from '../storage/atomic-file.ts';
import { totalPeriodActivityOf } from './clan-blk.ts';
import { buildDefaultPeriods, createDefaultClans } from './clan-seeds.ts';
import {
  ClanRole,
  roleNameOf,
  type ClanBestReward,
  type ClanLogEntry,
  type ClanMemberRecord,
  type ClanRecord,
} from './clan-types.ts';

interface StoredClansFile {
  nextClanId: number;
  clans: ClanRecord[];
}

export interface LeaderboardQuery {
  readonly start: number;
  readonly count: number;
  readonly sortField: string;
  readonly clanId?: string | undefined;
  readonly prefix?: string | undefined;
  readonly filterOpen?: boolean | undefined;
  readonly filterNotFull?: boolean | undefined;
  readonly filterAutoAccept?: boolean | undefined;
}

export class ClanStore {
  readonly #filePath: string;
  #state: StoredClansFile;

  constructor(dataFolder: string) {
    this.#filePath = join(dataFolder, 'clans.json');
    this.#state = this.#loadOrSeed();
  }

  #loadOrSeed(): StoredClansFile {
    if (existsSync(this.#filePath)) {
      const parsed = JSON.parse(readFileSync(this.#filePath, 'utf8')) as StoredClansFile;
      if (Array.isArray(parsed.clans) && typeof parsed.nextClanId === 'number') {
        return parsed;
      }
    }
    const seeded: StoredClansFile = {
      nextClanId: 600001,
      clans: createDefaultClans(),
    };
    this.#save(seeded);
    return seeded;
  }

  #save(state: StoredClansFile = this.#state): void {
    writeFileAtomic(this.#filePath, JSON.stringify(state, null, 2));
  }

  byId(clanId: string): ClanRecord | undefined {
    return this.#state.clans.find((c) => c.id === clanId);
  }

  findClan(query: { readonly clanId?: string | undefined; readonly clanName?: string | undefined; readonly clanTag?: string | undefined }): ClanRecord | undefined {
    if (query.clanId && query.clanId !== '-1') {
      const byId = this.byId(query.clanId);
      if (byId) return byId;
    }
    if (query.clanName) {
      const lower = query.clanName.toLowerCase();
      const byName = this.#state.clans.find((c) => c.name.toLowerCase() === lower);
      if (byName) return byName;
    }
    if (query.clanTag) {
      const lower = query.clanTag.toLowerCase();
      const byTag = this.#state.clans.find((c) => c.tag.toLowerCase() === lower);
      if (byTag) return byTag;
    }
    return undefined;
  }

  clanOfUser(userId: string): { readonly clan: ClanRecord; readonly member: ClanMemberRecord } | undefined {
    for (const clan of this.#state.clans) {
      const member = clan.members.find((m) => m.uid === userId);
      if (member) return { clan, member };
    }
    return undefined;
  }

  pendingRequestOfUser(userId: string): ClanRecord | undefined {
    return this.#state.clans.find((c) => c.candidates.some((cand) => cand.uid === userId));
  }

  earnedSquadronExpOf(userId: string): number {
    return this.clanOfUser(userId)?.member.earnedSquadronExp ?? 0;
  }

  npcMemberByUid(uid: string): { readonly clan: ClanRecord; readonly member: ClanMemberRecord } | undefined {
    for (const clan of this.#state.clans) {
      const member = clan.members.find((m) => m.uid === uid && m.isNpc);
      if (member) return { clan, member };
    }
    return undefined;
  }

  /** Keep a player's profile top-level clan fields and earned squadron RP aligned with `clans.json`. */
  syncProfile(profile: BlkBlock, account: Account): void {
    const found = this.clanOfUser(account.userId);
    if (found) {
      const { clan, member } = found;
      if (member.nick !== account.nick) {
        const idx = clan.members.findIndex((m) => m.uid === account.userId);
        if (idx >= 0) {
          clan.members[idx] = { ...member, nick: account.nick };
          this.#save();
        }
      }
      setClanMembership(profile, {
        clanId: clan.id,
        clanTag: clan.tag,
        clanName: clan.name,
        clanType: clan.type,
        role: member.role,
      });
      syncStoredClanEarnedExp(profile, member.earnedSquadronExp);
      return;
    }

    const pending = this.pendingRequestOfUser(account.userId);
    if (pending) {
      setPendingClanRequest(profile, { clanId: pending.id, clanTag: pending.tag, clanName: pending.name });
    } else if (clanMembershipOf(profile).clanId !== '-1' || clanMembershipOf(profile).requestedClanId !== '-1') {
      clearClanMembership(profile);
    }
  }

  queryLeaderboard(query: LeaderboardQuery): ReadonlyArray<{ readonly clan: ClanRecord; readonly pos: number }> {
    const sorted = [...this.#state.clans].sort((a, b) => metricOf(b, query.sortField) - metricOf(a, query.sortField));
    const withPos = sorted.map((clan, index) => ({ clan, pos: index }));

    if (query.clanId && query.clanId !== '-1') {
      return withPos.filter((entry) => entry.clan.id === query.clanId);
    }

    const prefix = query.prefix?.trim().toLowerCase() ?? '';
    const filtered = withPos.filter(({ clan }) => {
      if (query.filterOpen && clan.status === 'closed') return false;
      if (query.filterNotFull && clan.members.length >= clan.mlimit) return false;
      if (query.filterAutoAccept && !clan.autoaccept) return false;
      if (prefix) {
        const strippedTag = stripDecorators(clan.tag).toLowerCase();
        const matchName = clan.name.toLowerCase().includes(prefix);
        const matchTag = clan.tag.toLowerCase().includes(prefix) || strippedTag.includes(prefix);
        if (!matchName && !matchTag) return false;
      }
      return true;
    });

    const start = Math.max(0, query.start);
    const count = query.count > 0 ? query.count : 20;
    return filtered.slice(start, start + count);
  }

  createClan(
    profile: BlkBlock,
    account: Account,
    economy: ClanEconomy,
    input: {
      readonly name: string;
      readonly tag: string;
      readonly slogan: string;
      readonly region: string;
      readonly desc: string;
      readonly announcement: string;
      readonly type: ClanKind;
      readonly offered: Price;
    },
    nowSec = Math.floor(Date.now() / 1000),
  ): RuleOutcome {
    if (this.clanOfUser(account.userId)) return refused('NOT_AVAILABLE');
    const name = input.name.trim();
    const tag = input.tag.trim();
    if (!name || !tag) return refused('BAD_PARAMS');

    if (this.#state.clans.some((c) => c.name.toLowerCase() === name.toLowerCase() || stripDecorators(c.tag).toLowerCase() === stripDecorators(tag).toLowerCase())) {
      return refused('NOT_AVAILABLE');
    }

    const expectedPrice: Price = input.type === 'battalion'
      ? { silverLions: economy.battalionCreateSilver, goldenEagles: economy.battalionCreateGold }
      : { silverLions: economy.normalCreateSilver, goldenEagles: economy.normalCreateGold };

    if (input.offered.silverLions !== expectedPrice.silverLions || input.offered.goldenEagles !== expectedPrice.goldenEagles) {
      return refused('PRICE_CHANGED');
    }
    if (!canAfford(profile, expectedPrice)) return refused('NOT_ENOUGH_MONEY');

    this.#clearCandidateEverywhere(account.userId);
    pay(profile, expectedPrice);

    const id = String(this.#state.nextClanId++);
    const todayDay = Math.floor(nowSec / 86400);
    const periods = buildDefaultPeriods(todayDay, 360);
    const earnedSquadronExp = periods.reduce((s, p) => s + p.exp, 0);

    const leaderMember: ClanMemberRecord = {
      uid: account.userId,
      nick: account.nick,
      role: ClanRole.LEADER,
      joinDateSec: nowSec,
      curActivity: 360,
      totalActivity: periods.reduce((s, p) => s + p.activity, 0),
      earnedSquadronExp,
      ratingArc: 1500,
      ratingHist: 1500,
      ratingSim: 1500,
      periods,
    };

    const created: ClanRecord = {
      id,
      name,
      tag,
      lastPaidTag: tag,
      type: input.type,
      slogan: input.slogan,
      desc: input.type === 'normal' ? input.desc : '',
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
        dr_era5_arc: 1500,
        dr_era5_hist: 1500,
        dr_era5_sim: 1500,
        akills_arc: 0,
        akills_hist: 0,
        akills_sim: 0,
        gkills_arc: 0,
        gkills_hist: 0,
        gkills_sim: 0,
        deaths_arc: 0,
        deaths_hist: 0,
        deaths_sim: 0,
        ftime_arc: 0,
        ftime_hist: 0,
        ftime_sim: 0,
      },
      members: [leaderMember],
      candidates: [],
      blacklist: [],
      logs: [
        {
          id: 1,
          ev: 'create',
          timeSec: nowSec,
          uId: account.userId,
          uN: account.nick,
          name,
          type: input.type,
          tag,
          desc: input.type === 'normal' ? input.desc : '',
          slogan: input.slogan,
          region: input.region,
          announcement: input.announcement,
        },
      ],
      bestRewards: [],
    };

    this.#state.clans.unshift(created);
    this.#save();
    this.syncProfile(profile, account);
    return ACCEPTED;
  }

  editClanInfo(
    profile: BlkBlock,
    account: Account,
    economy: ClanEconomy,
    clanId: string,
    changes: {
      readonly name?: string | undefined;
      readonly tag?: string | undefined;
      readonly desc?: string | undefined;
      readonly slogan?: string | undefined;
      readonly announcement?: string | undefined;
      readonly region?: string | undefined;
      readonly status?: 'open' | 'closed' | undefined;
    },
    nowSec = Math.floor(Date.now() / 1000),
  ): RuleOutcome {
    const clan = clanId && clanId !== '-1' ? this.byId(clanId) : this.clanOfUser(account.userId)?.clan;
    if (!clan) return refused('NOT_AVAILABLE');

    const changedPrimary = (changes.name !== undefined && changes.name !== clan.name)
      || (changes.tag !== undefined && changes.tag !== clan.tag);
    if (changedPrimary && clan.type === 'battalion') {
      const isNameChanged = changes.name !== undefined && changes.name !== clan.name;
      const isCoreTagChanged = changes.tag !== undefined && stripDecorators(changes.tag) !== stripDecorators(clan.tag);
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
    this.#appendLog(clan, {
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
    this.#save();
    this.syncProfile(profile, account);
    return ACCEPTED;
  }

  upgradeClanToNormal(
    profile: BlkBlock,
    account: Account,
    economy: ClanEconomy,
    clanId: string,
    input: { readonly tag: string; readonly desc: string; readonly announcement: string },
    nowSec = Math.floor(Date.now() / 1000),
  ): RuleOutcome {
    const clan = clanId && clanId !== '-1' ? this.byId(clanId) : this.clanOfUser(account.userId)?.clan;
    if (!clan || clan.type !== 'battalion') return refused('NOT_AVAILABLE');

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

    this.#appendLog(clan, {
      ev: 'upgrade',
      timeSec: nowSec,
      uId: account.userId,
      uN: account.nick,
      type: 'normal',
      tag: clan.tag,
      desc: clan.desc,
    });
    this.#save();
    this.syncProfile(profile, account);
    return ACCEPTED;
  }

  upgradeMembersLimit(
    profile: BlkBlock,
    account: Account,
    economy: ClanEconomy,
    clanId: string,
    nowSec = Math.floor(Date.now() / 1000),
  ): RuleOutcome {
    const clan = clanId && clanId !== '-1' ? this.byId(clanId) : this.clanOfUser(account.userId)?.clan;
    if (!clan || clan.type !== 'battalion') return refused('NOT_AVAILABLE');
    if (clan.mlimit >= economy.battalionMembersUpgradeLimit) return refused('NOT_AVAILABLE');

    const price: Price = { silverLions: 0, goldenEagles: economy.battalionMembersUpgradeGold };
    if (!canAfford(profile, price)) return refused('NOT_ENOUGH_MONEY');

    const oldLimit = clan.mlimit;
    pay(profile, price);
    clan.mlimit = Math.min(economy.battalionMembersUpgradeLimit, clan.mlimit + economy.battalionMembersUpgradeStep);
    clan.mspent += economy.battalionMembersUpgradeGold;

    this.#appendLog(clan, {
      ev: 'upgrade_members',
      timeSec: nowSec,
      uId: account.userId,
      uN: account.nick,
      old: String(oldLimit),
      new: String(clan.mlimit),
    });
    this.#save();
    this.syncProfile(profile, account);
    return ACCEPTED;
  }

  setMembershipRequirements(clanId: string, account: Account, reqBlk: BlkBlock | undefined, autoaccept: boolean): void {
    const clan = clanId && clanId !== '-1' ? this.byId(clanId) : this.clanOfUser(account.userId)?.clan;
    if (!clan) return;
    clan.autoaccept = autoaccept;
    if (reqBlk) clan.membershipReqBlk = structuredClone(reqBlk);
    else delete clan.membershipReqBlk;
    this.#save();
  }

  requestOrCancelMembership(
    profile: BlkBlock,
    account: Account,
    query: {
      readonly clanId?: string | undefined;
      readonly clanName?: string | undefined;
      readonly clanTag?: string | undefined;
      readonly cancel?: boolean | undefined;
      readonly comment?: string | undefined;
    },
    nowSec = Math.floor(Date.now() / 1000),
  ): RuleOutcome {
    if (query.cancel || (!query.clanId && !query.clanName && !query.clanTag) || query.clanId === '-1') {
      this.#clearCandidateEverywhere(account.userId);
      this.#save();
      this.syncProfile(profile, account);
      return ACCEPTED;
    }

    if (this.clanOfUser(account.userId)) return refused('NOT_AVAILABLE');
    const clan = this.findClan(query);
    if (!clan || clan.status === 'closed' || clan.members.length >= clan.mlimit) return refused('NOT_AVAILABLE');
    if (clan.blacklist.some((b) => b.uid === account.userId)) return refused('NOT_AVAILABLE');

    this.#clearCandidateEverywhere(account.userId);

    if (clan.autoaccept) {
      this.#addMemberToClan(clan, account.userId, account.nick, ClanRole.REGULAR, account.userId, account.nick, nowSec);
    } else {
      clan.candidates.push({
        uid: account.userId,
        nick: account.nick,
        comment: query.comment ?? '',
        dateSec: nowSec,
      });
    }
    this.#save();
    this.syncProfile(profile, account);
    return ACCEPTED;
  }

  leaveClan(profile: BlkBlock, account: Account, nowSec = Math.floor(Date.now() / 1000)): RuleOutcome {
    const found = this.clanOfUser(account.userId);
    if (!found) return refused('NOT_AVAILABLE');
    const { clan } = found;

    clan.members = clan.members.filter((m) => m.uid !== account.userId);
    if (clan.members.length === 0) {
      this.#state.clans = this.#state.clans.filter((c) => c.id !== clan.id);
    } else {
      if (!clan.members.some((m) => m.role === ClanRole.LEADER)) {
        clan.members[0] = { ...clan.members[0]!, role: ClanRole.LEADER };
      }
      this.#appendLog(clan, {
        ev: 'rem',
        timeSec: nowSec,
        uId: account.userId,
        uN: account.nick,
        uid: account.userId,
        nick: account.nick,
      });
    }
    this.#save();
    clearClanMembership(profile);
    return ACCEPTED;
  }

  disbandClan(profile: BlkBlock, account: Account, clanId?: string): RuleOutcome {
    const clan = clanId && clanId !== '-1' ? this.byId(clanId) : this.clanOfUser(account.userId)?.clan;
    if (!clan) return refused('NOT_AVAILABLE');
    this.#state.clans = this.#state.clans.filter((c) => c.id !== clan.id);
    this.#save();
    this.syncProfile(profile, account);
    return ACCEPTED;
  }

  acceptCandidate(initiator: Account, clanId: string | undefined, targetUid: string, targetNick: string, role: number, nowSec = Math.floor(Date.now() / 1000)): boolean {
    const clan = clanId && clanId !== '-1' ? this.byId(clanId) : this.clanOfUser(initiator.userId)?.clan;
    if (!clan || clan.members.length >= clan.mlimit) return false;
    const cand = clan.candidates.find((c) => c.uid === targetUid);
    const nick = cand?.nick ?? targetNick;
    clan.candidates = clan.candidates.filter((c) => c.uid !== targetUid);
    this.#addMemberToClan(clan, targetUid, nick, role || ClanRole.REGULAR, initiator.userId, initiator.nick, nowSec);
    this.#save();
    return true;
  }

  rejectCandidate(initiator: Account, clanId: string | undefined, targetUid: string, comments: string, nowSec = Math.floor(Date.now() / 1000)): boolean {
    const clan = clanId && clanId !== '-1' ? this.byId(clanId) : this.clanOfUser(initiator.userId)?.clan;
    if (!clan) return false;
    const cand = clan.candidates.find((c) => c.uid === targetUid);
    if (!cand) return false;
    clan.candidates = clan.candidates.filter((c) => c.uid !== targetUid);
    this.#appendLog(clan, {
      ev: 'reject_candidate',
      timeSec: nowSec,
      uId: initiator.userId,
      uN: initiator.nick,
      uid: cand.uid,
      nick: cand.nick,
      comments,
    });
    this.#save();
    return true;
  }

  dismissMember(initiator: Account, targetUid: string, comments: string, nowSec = Math.floor(Date.now() / 1000)): boolean {
    const clan = this.clanOfUser(initiator.userId)?.clan;
    if (!clan || targetUid === initiator.userId) return false;
    const member = clan.members.find((m) => m.uid === targetUid);
    if (!member) return false;
    clan.members = clan.members.filter((m) => m.uid !== targetUid);
    this.#appendLog(clan, {
      ev: 'rem',
      timeSec: nowSec,
      uId: initiator.userId,
      uN: initiator.nick,
      uid: member.uid,
      nick: member.nick,
      comments,
    });
    this.#save();
    return true;
  }

  changeMemberRole(initiator: Account, targetUid: string, newRole: number, nowSec = Math.floor(Date.now() / 1000)): boolean {
    const clan = this.clanOfUser(initiator.userId)?.clan;
    if (!clan) return false;
    const idx = clan.members.findIndex((m) => m.uid === targetUid);
    if (idx < 0) return false;
    const prev = clan.members[idx]!;
    clan.members[idx] = { ...prev, role: newRole };
    this.#appendLog(clan, {
      ev: 'role',
      timeSec: nowSec,
      uId: initiator.userId,
      uN: initiator.nick,
      uid: prev.uid,
      nick: prev.nick,
      old: roleNameOf(prev.role),
      new: roleNameOf(newRole),
    });
    this.#save();
    return true;
  }

  editBlacklist(
    initiator: Account,
    clanId: string | undefined,
    targetUid: string,
    targetNick: string,
    add: boolean,
    comments: string,
    nowSec = Math.floor(Date.now() / 1000),
  ): boolean {
    const clan = clanId && clanId !== '-1' ? this.byId(clanId) : this.clanOfUser(initiator.userId)?.clan;
    if (!clan) return false;
    if (add) {
      clan.candidates = clan.candidates.filter((c) => c.uid !== targetUid);
      if (!clan.blacklist.some((b) => b.uid === targetUid)) {
        clan.blacklist.push({
          uid: targetUid,
          nick: targetNick || `Pilot_${targetUid}`,
          initiatorUid: initiator.userId,
          initiatorNick: initiator.nick,
          comments,
          dateSec: nowSec,
        });
      }
      this.#appendLog(clan, {
        ev: 'add_to_blacklist',
        timeSec: nowSec,
        uId: initiator.userId,
        uN: initiator.nick,
        uid: targetUid,
        nick: targetNick || `Pilot_${targetUid}`,
        comments,
      });
    } else {
      const existing = clan.blacklist.find((b) => b.uid === targetUid);
      clan.blacklist = clan.blacklist.filter((b) => b.uid !== targetUid);
      this.#appendLog(clan, {
        ev: 'remove_from_blacklist',
        timeSec: nowSec,
        uId: initiator.userId,
        uN: initiator.nick,
        uid: targetUid,
        nick: existing?.nick ?? targetNick,
        comments,
      });
    }
    this.#save();
    return true;
  }

  setBestRewards(clanId: string, rewards: readonly ClanBestReward[]): void {
    const clan = this.byId(clanId);
    if (!clan) return;
    clan.bestRewards = [...rewards];
    this.#save();
  }

  #addMemberToClan(
    clan: ClanRecord,
    uid: string,
    nick: string,
    role: number,
    initiatorUid: string,
    initiatorNick: string,
    nowSec: number,
  ): void {
    if (clan.members.some((m) => m.uid === uid)) return;
    const todayDay = Math.floor(nowSec / 86400);
    const periods = buildDefaultPeriods(todayDay, 360);
    clan.members.push({
      uid,
      nick,
      role,
      joinDateSec: nowSec,
      curActivity: 360,
      totalActivity: periods.reduce((s, p) => s + p.activity, 0),
      earnedSquadronExp: periods.reduce((s, p) => s + p.exp, 0),
      ratingArc: 1450,
      ratingHist: 1500,
      ratingSim: 1400,
      periods,
    });
    this.#appendLog(clan, {
      ev: 'add',
      timeSec: nowSec,
      uId: initiatorUid,
      uN: initiatorNick,
      uid,
      nick,
      role: roleNameOf(role),
    });
  }

  #clearCandidateEverywhere(userId: string): void {
    for (const clan of this.#state.clans) {
      clan.candidates = clan.candidates.filter((c) => c.uid !== userId);
    }
  }

  #appendLog(clan: ClanRecord, entry: Omit<ClanLogEntry, 'id'>): void {
    const nextId = clan.logs.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    clan.logs.push({ id: nextId, ...entry });
  }
}

function stripDecorators(tag: string): string {
  return tag.replace(/^[\[\-\.\=\^\*]+|[\]\-\.\=\^\*]+$/g, '');
}

function metricOf(clan: ClanRecord, sortField: string): number {
  switch (sortField) {
    case 'activity':
    case 'clan_activity_by_periods':
      return totalPeriodActivityOf(clan);
    case 'members_cnt':
      return clan.members.length;
    case 'dr_era5_arc':
      return clan.stats.dr_era5_arc;
    case 'dr_era5_sim':
      return clan.stats.dr_era5_sim;
    case 'dr_era5_hist':
    default:
      return clan.stats.dr_era5_hist;
  }
}
