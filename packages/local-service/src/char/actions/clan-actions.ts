/**
 * Char action handlers for squadron (clan) directory, creation, upgrades, and player
 * membership requests. Officer moderation and squadron vehicle
 * research live in `clan-moderation-actions.ts` and `squadron-research-actions.ts`.
 */
import { emptyBlock, findBlock, type BlkBlock } from '@wto/blk';
import type { Account, AccountStore } from '../../accounts/account-store.ts';
import {
  toClanInfoBlk,
  toClanLeaderboardRowBlk,
  toClanLogBlk,
  toClanShortInfoBlk,
} from '../../clans/clan-blk.ts';
import type { ClanStore } from '../../clans/clan-store.ts';
import { clientProfile } from '../../profile/client-profile.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { Price } from '../../profile/profile-currency.ts';
import type { ResearchRules } from '../../research/research-rules.ts';
import type { RuleOutcome } from '../../research/rule-outcome.ts';
import type { CharActionContext, CharActionHandler } from '../char-action.ts';
import { withAccount } from './account-context.ts';
import {
  boolParam,
  headerOrPayloadBool,
  headerOrPayloadId,
  headerOrPayloadInt,
  headerOrPayloadString,
  intParam,
  stringParam,
} from './payload-params.ts';

export function priceFromClanPayload(payload: BlkBlock): Price {
  return {
    silverLions: intParam(payload, 'cost') ?? 0,
    goldenEagles: intParam(payload, 'costGold') ?? 0,
  };
}

export function clanProfileRuleAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  _clans: ClanStore,
  run: (context: CharActionContext, profile: BlkBlock, account: Account) => RuleOutcome,
): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    let outcome: RuleOutcome = { ok: false, refusal: 'BAD_PARAMS' };
    const updated = profiles.updateWhen(account.userId, (saved) => {
      outcome = run(context, saved, account);
      return outcome.ok;
    });
    if (!updated) return { kind: 'error', code: outcome.ok ? 'BAD_PARAMS' : outcome.refusal };
    return { kind: 'data', blk: clientProfile(updated, account) };
  });
}

export function clanGetAction(accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const clanId = headerOrPayloadId(context, 'clanId') ?? headerOrPayloadId(context, '_id');
    const clanName = headerOrPayloadString(context, 'clanName');
    const clanTag = headerOrPayloadString(context, 'clanTag');
    const clan = (!clanId && !clanName && !clanTag)
      ? clans.clanOfUser(account.userId)?.clan
      : clans.findClan({ clanId, clanName, clanTag });
    if (!clan) return { kind: 'error', code: 'CLAN_NOT_FOUND' };
    return { kind: 'data', blk: toClanInfoBlk(clan, clans.tuning) };
  });
}

export function clanGetLeaderboardAction(clans: ClanStore): CharActionHandler {
  return (context) => {
    const rows = clans.queryLeaderboard({
      start: headerOrPayloadInt(context, 'start') ?? 0,
      count: headerOrPayloadInt(context, 'count') ?? 20,
      sortField: headerOrPayloadString(context, 'sortField') ?? 'dr_era5_hist',
      clanId: headerOrPayloadId(context, 'clanId'),
      filterOpen: headerOrPayloadBool(context, 'filterOpen') ?? false,
      filterNotFull: headerOrPayloadBool(context, 'filterNotFull') ?? false,
      filterAutoAccept: headerOrPayloadBool(context, 'filterAutoAccept') ?? false,
    });
    return { kind: 'data', blk: { name: '', params: [], blocks: rows.map((r) => toClanLeaderboardRowBlk(r.clan, r.pos, clans.tuning)) } };
  };
}

export function clanFindByPrefixAction(clans: ClanStore): CharActionHandler {
  return (context) => {
    const prefix = headerOrPayloadString(context, 'namePrefix') ?? headerOrPayloadString(context, 'tagPrefix') ?? '';
    const rows = clans.queryLeaderboard({
      start: headerOrPayloadInt(context, 'start') ?? 0,
      count: headerOrPayloadInt(context, 'count') ?? 20,
      sortField: 'activity',
      prefix,
      filterOpen: headerOrPayloadBool(context, 'filterOpen') ?? false,
      filterNotFull: headerOrPayloadBool(context, 'filterNotFull') ?? false,
      filterAutoAccept: headerOrPayloadBool(context, 'filterAutoAccept') ?? false,
    });
    return { kind: 'data', blk: { name: '', params: [], blocks: rows.map((r) => toClanLeaderboardRowBlk(r.clan, r.pos, clans.tuning)) } };
  };
}

export function clansListShortInfoAction(clans: ClanStore): CharActionHandler {
  return (context) => {
    const body = context.payload && findBlock(context.payload, 'body');
    const requestedIds = (body?.params ?? [])
      .filter((p) => p.name === 'clanId' && p.value.type === 'string')
      .map((p) => (p.value as { type: 'string'; value: string }).value);
    const blocks = requestedIds.flatMap((id) => {
      const clan = clans.byId(id);
      return clan ? [toClanShortInfoBlk(clan, clans.tuning)] : [];
    });
    return { kind: 'data', blk: { name: '', params: [], blocks } };
  };
}

export function clanGetLogAction(accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const clanId = headerOrPayloadId(context, '_id') ?? headerOrPayloadId(context, 'clanId');
    const clan = clanId && clanId !== '-1' ? clans.byId(clanId) : clans.clanOfUser(account.userId)?.clan;
    if (!clan) return { kind: 'data', blk: emptyBlock() };
    const count = headerOrPayloadInt(context, 'count') ?? 20;
    const events = headerOrPayloadString(context, 'events');
    const last = headerOrPayloadString(context, 'last');
    return { kind: 'data', blk: toClanLogBlk(clan, count, events, last) };
  });
}

export function clanCreateAction(profiles: PlayerProfiles, accounts: AccountStore, clans: ClanStore, rules: ResearchRules): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) => {
    const payload = context.payload;
    const offered = payload && priceFromClanPayload(payload);
    const rawType = payload && stringParam(payload, 'type');
    if (!payload || !offered || (rawType !== 'normal' && rawType !== 'battalion')) {
      return { ok: false, refusal: 'BAD_PARAMS' };
    }
    return clans.createClan(profile, account, rules.clanEconomy, {
      name: stringParam(payload, 'name') ?? '',
      tag: stringParam(payload, 'tag') ?? '',
      slogan: stringParam(payload, 'slogan') ?? '',
      region: stringParam(payload, 'region') ?? '',
      desc: stringParam(payload, 'desc') ?? '',
      announcement: stringParam(payload, 'announcement') ?? '',
      type: rawType,
      offered,
    });
  });
}

export function clanChangeInfoAction(profiles: PlayerProfiles, accounts: AccountStore, clans: ClanStore, rules: ResearchRules): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) => {
    const payload = context.payload;
    if (!payload) return { ok: false, refusal: 'BAD_PARAMS' };
    const clanId = headerOrPayloadId(context, '_id') ?? '-1';
    const rawStatus = stringParam(payload, 'status');
    return clans.editClanInfo(profile, account, rules.clanEconomy, clanId, {
      name: stringParam(payload, 'name'),
      tag: stringParam(payload, 'tag'),
      desc: stringParam(payload, 'desc'),
      slogan: stringParam(payload, 'slogan'),
      announcement: stringParam(payload, 'announcement'),
      region: stringParam(payload, 'region'),
      status: rawStatus === 'closed' ? 'closed' : rawStatus === 'open' ? 'open' : undefined,
    });
  });
}

export function clanUpgradeAction(profiles: PlayerProfiles, accounts: AccountStore, clans: ClanStore, rules: ResearchRules): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) => {
    const payload = context.payload;
    if (!payload) return { ok: false, refusal: 'BAD_PARAMS' };
    const clanId = headerOrPayloadId(context, '_id') ?? '-1';
    return clans.upgradeClanToNormal(profile, account, rules.clanEconomy, clanId, {
      tag: stringParam(payload, 'tag') ?? '',
      desc: stringParam(payload, 'desc') ?? '',
      announcement: stringParam(payload, 'announcement') ?? '',
    });
  });
}

export function clanMembersUpgradeAction(profiles: PlayerProfiles, accounts: AccountStore, clans: ClanStore, rules: ResearchRules): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) => {
    const clanId = headerOrPayloadId(context, '_id') ?? '-1';
    return clans.upgradeMembersLimit(profile, account, rules.clanEconomy, clanId);
  });
}

export function clanSetMembershipReqAction(accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const payload = context.payload;
    const clanId = headerOrPayloadId(context, '_id') ?? '-1';
    const reqBlk = payload && findBlock(payload, 'membership_req');
    const autoaccept = (payload && boolParam(payload, 'autoaccept')) ?? false;
    if (!clans.setMembershipRequirements(clanId, account, reqBlk, autoaccept)) {
      return { kind: 'error', code: 'NOT_AVAILABLE' };
    }
    return { kind: 'done' };
  });
}

export function clanMembershipRequestAction(profiles: PlayerProfiles, accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) => {
    const clanId = headerOrPayloadId(context, '_id') ?? headerOrPayloadId(context, 'requestedClanId');
    const clanName = headerOrPayloadString(context, 'name');
    const clanTag = headerOrPayloadString(context, 'tag');
    const cancel = headerOrPayloadBool(context, 'cancelRequest') ?? false;
    const comment = headerOrPayloadString(context, 'comments');
    return clans.requestOrCancelMembership(profile, account, { clanId, clanName, clanTag, cancel, comment });
  });
}

export function clanLeaveAction(profiles: PlayerProfiles, accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (_context, profile, account) =>
    clans.leaveClan(profile, account));
}

export function clanDisbandAction(profiles: PlayerProfiles, accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) =>
    clans.disbandClan(profile, account, headerOrPayloadId(context, 'requestedClanId') ?? headerOrPayloadId(context, '_id')));
}

export function clanSyncProfileAction(profiles: PlayerProfiles, accounts: AccountStore, _clans: ClanStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const updated = profiles.profileOf(account.userId);
    return { kind: 'data', blk: clientProfile(updated, account) };
  });
}
