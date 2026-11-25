/**
 * Char action handlers for squadron (clan) directory, creation, upgrades, and player
 * membership requests. Officer moderation and squadron vehicle
 * research live in `clan-moderation-actions.ts` and `squadron-research-actions.ts`.
 */
import { emptyBlock, findBlock, findParam, type BlkBlock } from '@wto/blk';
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
import { boolParam, intParam, stringParam } from './payload-params.ts';

export function priceFromClanPayload(payload: BlkBlock): Price {
  return {
    silverLions: intParam(payload, 'cost') ?? 0,
    goldenEagles: intParam(payload, 'costGold') ?? 0,
  };
}

export function clanProfileRuleAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
  run: (context: CharActionContext, profile: BlkBlock, account: Account) => RuleOutcome,
): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    let outcome: RuleOutcome = { ok: false, refusal: 'BAD_PARAMS' };
    const updated = profiles.updateWhen(account.userId, (saved) => {
      clans.syncProfile(saved, account);
      outcome = run(context, saved, account);
      return outcome.ok;
    });
    if (!updated) return { kind: 'error', code: outcome.ok ? 'BAD_PARAMS' : outcome.refusal };
    return { kind: 'data', blk: clientProfile(updated, account, clans) };
  });
}

export function clanParamOrHeader(context: CharActionContext, name: string): string | undefined {
  return (context.payload ? stringParam(context.payload, name) : undefined) ?? context.headerParam(name);
}

export function clanStrOrIntId(context: CharActionContext, name: string): string | undefined {
  if (context.payload) {
    const param = findParam(context.payload, name)?.value;
    if (param?.type === 'string' && param.value !== '') return param.value;
    if (param?.type === 'int64') return param.value.toString();
    if (param?.type === 'int') return String(param.value);
  }
  const hdr = context.headerParam(name);
  return hdr && hdr !== '' ? hdr : undefined;
}

export function clanGetAction(accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const clanId = clanStrOrIntId(context, 'clanId') ?? clanStrOrIntId(context, '_id');
    const clanName = clanParamOrHeader(context, 'clanName');
    const clanTag = clanParamOrHeader(context, 'clanTag');
    const clan = (!clanId && !clanName && !clanTag)
      ? clans.clanOfUser(account.userId)?.clan
      : clans.findClan({ clanId, clanName, clanTag });
    if (!clan) return { kind: 'error', code: 'CLAN_NOT_FOUND' };
    return { kind: 'data', blk: toClanInfoBlk(clan) };
  });
}

export function clanGetLeaderboardAction(clans: ClanStore): CharActionHandler {
  return (context) => {
    const payload = context.payload;
    const rows = clans.queryLeaderboard({
      start: (payload && intParam(payload, 'start')) ?? 0,
      count: (payload && intParam(payload, 'count')) ?? 20,
      sortField: (payload && stringParam(payload, 'sortField')) ?? 'dr_era5_hist',
      clanId: payload ? stringParam(payload, 'clanId') : undefined,
      filterOpen: payload ? stringParam(payload, 'filterOpen') === 'on' : false,
      filterNotFull: payload ? stringParam(payload, 'filterNotFull') === 'on' : false,
      filterAutoAccept: payload ? stringParam(payload, 'filterAutoAccept') === 'on' : false,
    });
    return { kind: 'data', blk: { name: '', params: [], blocks: rows.map((r) => toClanLeaderboardRowBlk(r.clan, r.pos)) } };
  };
}

export function clanFindByPrefixAction(clans: ClanStore): CharActionHandler {
  return (context) => {
    const payload = context.payload;
    const prefix = (payload && (stringParam(payload, 'namePrefix') ?? stringParam(payload, 'tagPrefix'))) ?? '';
    const rows = clans.queryLeaderboard({
      start: (payload && intParam(payload, 'start')) ?? 0,
      count: (payload && intParam(payload, 'count')) ?? 20,
      sortField: 'activity',
      prefix,
      filterOpen: payload ? stringParam(payload, 'filterOpen') === 'on' : false,
      filterNotFull: payload ? stringParam(payload, 'filterNotFull') === 'on' : false,
      filterAutoAccept: payload ? stringParam(payload, 'filterAutoAccept') === 'on' : false,
    });
    return { kind: 'data', blk: { name: '', params: [], blocks: rows.map((r) => toClanLeaderboardRowBlk(r.clan, r.pos)) } };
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
      return clan ? [toClanShortInfoBlk(clan)] : [];
    });
    return { kind: 'data', blk: { name: '', params: [], blocks } };
  };
}

export function clanGetLogAction(accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const clanId = clanStrOrIntId(context, '_id') ?? clanStrOrIntId(context, 'clanId');
    const clan = clanId && clanId !== '-1' ? clans.byId(clanId) : clans.clanOfUser(account.userId)?.clan;
    if (!clan) return { kind: 'data', blk: emptyBlock() };
    const count = (context.payload && intParam(context.payload, 'count')) ?? 20;
    const events = context.payload ? stringParam(context.payload, 'events') : undefined;
    const last = context.payload ? stringParam(context.payload, 'last') : undefined;
    return { kind: 'data', blk: toClanLogBlk(clan, count, events, last) };
  });
}

export function clanCreateAction(profiles: PlayerProfiles, accounts: AccountStore, clans: ClanStore, rules: ResearchRules): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) => {
    const payload = context.payload;
    const offered = payload && priceFromClanPayload(payload);
    if (!payload || !offered) return { ok: false, refusal: 'BAD_PARAMS' };
    const rawType = stringParam(payload, 'type');
    return clans.createClan(profile, account, rules.clanEconomy, {
      name: stringParam(payload, 'name') ?? '',
      tag: stringParam(payload, 'tag') ?? '',
      slogan: stringParam(payload, 'slogan') ?? '',
      region: stringParam(payload, 'region') ?? '',
      desc: stringParam(payload, 'desc') ?? '',
      announcement: stringParam(payload, 'announcement') ?? '',
      type: rawType === 'battalion' ? 'battalion' : 'normal',
      offered,
    });
  });
}

export function clanChangeInfoAction(profiles: PlayerProfiles, accounts: AccountStore, clans: ClanStore, rules: ResearchRules): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) => {
    const payload = context.payload;
    if (!payload) return { ok: false, refusal: 'BAD_PARAMS' };
    const clanId = clanStrOrIntId(context, '_id') ?? '-1';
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
    const clanId = clanStrOrIntId(context, '_id') ?? '-1';
    return clans.upgradeClanToNormal(profile, account, rules.clanEconomy, clanId, {
      tag: stringParam(payload, 'tag') ?? '',
      desc: stringParam(payload, 'desc') ?? '',
      announcement: stringParam(payload, 'announcement') ?? '',
    });
  });
}

export function clanMembersUpgradeAction(profiles: PlayerProfiles, accounts: AccountStore, clans: ClanStore, rules: ResearchRules): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) => {
    const clanId = clanStrOrIntId(context, '_id') ?? '-1';
    return clans.upgradeMembersLimit(profile, account, rules.clanEconomy, clanId);
  });
}

export function clanSetMembershipReqAction(accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const payload = context.payload;
    const clanId = clanStrOrIntId(context, '_id') ?? '-1';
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
    const clanId = clanStrOrIntId(context, '_id') ?? clanStrOrIntId(context, 'requestedClanId');
    const clanName = clanParamOrHeader(context, 'name');
    const clanTag = clanParamOrHeader(context, 'tag');
    const cancel = (context.payload && boolParam(context.payload, 'cancelRequest')) ?? false;
    const comment = clanParamOrHeader(context, 'comments');
    return clans.requestOrCancelMembership(profile, account, { clanId, clanName, clanTag, cancel, comment });
  });
}

export function clanLeaveAction(profiles: PlayerProfiles, accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (_context, profile, account) =>
    clans.leaveClan(profile, account));
}

export function clanDisbandAction(profiles: PlayerProfiles, accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) =>
    clans.disbandClan(profile, account, clanStrOrIntId(context, 'requestedClanId') ?? clanStrOrIntId(context, '_id')));
}

export function clanSyncProfileAction(profiles: PlayerProfiles, accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const updated = profiles.update(account.userId, (saved) => clans.syncProfile(saved, account));
    return { kind: 'data', blk: clientProfile(updated, account, clans) };
  });
}
