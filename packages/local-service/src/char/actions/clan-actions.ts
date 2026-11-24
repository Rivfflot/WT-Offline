/**
 * Char action handlers for squadrons (clans) and squadron vehicle research
 *.
 */
import { emptyBlock, findBlock, findParam, type BlkBlock } from '@wto/blk';
import type { AccountStore } from '../../accounts/account-store.ts';
import {
  toClanInfoBlk,
  toClanLeaderboardRowBlk,
  toClanLogBlk,
  toClanShortInfoBlk,
} from '../../clans/clan-blk.ts';
import type { ClanStore } from '../../clans/clan-store.ts';
import type { ClanBestReward } from '../../clans/clan-types.ts';
import { clientProfile } from '../../profile/client-profile.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { ResearchRules } from '../../research/research-rules.ts';
import type { RuleOutcome } from '../../research/rule-outcome.ts';
import {
  buyNotResearchedSquadronUnit,
  chooseSquadronResearchTarget,
  flushSquadronExpToUnit,
} from '../../research/squadron-research.ts';
import type { Price } from '../../profile/profile-currency.ts';
import type { CharActionContext, CharActionHandler } from '../char-action.ts';
import { withAccount } from './account-context.ts';
import { boolParam, intParam, stringParam } from './payload-params.ts';

function priceFromPayload(payload: BlkBlock): Price {
  return {
    silverLions: intParam(payload, 'cost') ?? 0,
    goldenEagles: intParam(payload, 'costGold') ?? 0,
  };
}

function clanProfileRuleAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
  run: (context: CharActionContext, profile: BlkBlock, account: ReturnType<AccountStore['byUserId']> & {}) => RuleOutcome,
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

export function clanGetAction(accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const clanId = strOrIntId(context, 'clanId') ?? strOrIntId(context, '_id');
    const clanName = paramOrHeader(context, 'clanName');
    const clanTag = paramOrHeader(context, 'clanTag');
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
    return {
      kind: 'data',
      blk: { name: '', params: [], blocks: rows.map((r) => toClanLeaderboardRowBlk(r.clan, r.pos)) },
    };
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
    return {
      kind: 'data',
      blk: { name: '', params: [], blocks: rows.map((r) => toClanLeaderboardRowBlk(r.clan, r.pos)) },
    };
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
    const clanId = strOrIntId(context, '_id') ?? strOrIntId(context, 'clanId');
    const clan = clanId && clanId !== '-1' ? clans.byId(clanId) : clans.clanOfUser(account.userId)?.clan;
    if (!clan) return { kind: 'data', blk: emptyBlock() };
    const count = (context.payload && intParam(context.payload, 'count')) ?? 20;
    const events = context.payload ? stringParam(context.payload, 'events') : undefined;
    const last = context.payload ? stringParam(context.payload, 'last') : undefined;
    return { kind: 'data', blk: toClanLogBlk(clan, count, events, last) };
  });
}

export function clanCreateAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
  rules: ResearchRules,
): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) => {
    const payload = context.payload;
    const offered = payload && priceFromPayload(payload);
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

export function clanChangeInfoAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
  rules: ResearchRules,
): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) => {
    const payload = context.payload;
    if (!payload) return { ok: false, refusal: 'BAD_PARAMS' };
    const clanId = strOrIntId(context, '_id') ?? '-1';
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

export function clanUpgradeAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
  rules: ResearchRules,
): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) => {
    const payload = context.payload;
    if (!payload) return { ok: false, refusal: 'BAD_PARAMS' };
    const clanId = strOrIntId(context, '_id') ?? '-1';
    return clans.upgradeClanToNormal(profile, account, rules.clanEconomy, clanId, {
      tag: stringParam(payload, 'tag') ?? '',
      desc: stringParam(payload, 'desc') ?? '',
      announcement: stringParam(payload, 'announcement') ?? '',
    });
  });
}

export function clanMembersUpgradeAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
  rules: ResearchRules,
): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) => {
    const clanId = strOrIntId(context, '_id') ?? '-1';
    return clans.upgradeMembersLimit(profile, account, rules.clanEconomy, clanId);
  });
}

export function clanSetMembershipReqAction(accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const payload = context.payload;
    const clanId = strOrIntId(context, '_id') ?? '-1';
    const reqBlk = payload && findBlock(payload, 'membership_req');
    const autoaccept = (payload && boolParam(payload, 'autoaccept')) ?? false;
    clans.setMembershipRequirements(clanId, account, reqBlk, autoaccept);
    return { kind: 'done' };
  });
}

export function clanMembershipRequestAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) => {
    const clanId = strOrIntId(context, '_id') ?? strOrIntId(context, 'requestedClanId');
    const clanName = paramOrHeader(context, 'name');
    const clanTag = paramOrHeader(context, 'tag');
    const cancel = (context.payload && boolParam(context.payload, 'cancelRequest')) ?? false;
    const comment = paramOrHeader(context, 'comments');
    return clans.requestOrCancelMembership(profile, account, { clanId, clanName, clanTag, cancel, comment });
  });
}

export function clanLeaveAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (_context, profile, account) =>
    clans.leaveClan(profile, account));
}

export function clanDisbandAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) =>
    clans.disbandClan(profile, account, strOrIntId(context, 'requestedClanId') ?? strOrIntId(context, '_id')));
}

export function clanSyncProfileAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const updated = profiles.update(account.userId, (saved) => clans.syncProfile(saved, account));
    return { kind: 'data', blk: clientProfile(updated, account, clans) };
  });
}

export function clanAcceptCandidateAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const targetUid = strOrIntId(context, 'userid') ?? '';
    const clanId = strOrIntId(context, '_id');
    const role = (context.payload && intParam(context.payload, 'role')) ?? 3;
    const targetAccount = accounts.byUserId(targetUid);
    if (!targetUid || !clans.acceptCandidate(account, clanId, targetUid, targetAccount?.nick ?? `Pilot_${targetUid}`, role)) {
      return { kind: 'error', code: 'NOT_AVAILABLE' };
    }
    if (targetAccount) {
      profiles.update(targetAccount.userId, (saved) => clans.syncProfile(saved, targetAccount));
    }
    return { kind: 'done' };
  });
}

export function clanRejectCandidateAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const targetUid = strOrIntId(context, 'userid') ?? '';
    const clanId = strOrIntId(context, '_id');
    const comments = paramOrHeader(context, 'comments') ?? '';
    if (!targetUid || !clans.rejectCandidate(account, clanId, targetUid, comments)) {
      return { kind: 'error', code: 'NOT_AVAILABLE' };
    }
    const targetAccount = accounts.byUserId(targetUid);
    if (targetAccount) {
      profiles.update(targetAccount.userId, (saved) => clans.syncProfile(saved, targetAccount));
    }
    return { kind: 'done' };
  });
}

export function clanDismissMemberAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const targetUid = strOrIntId(context, 'userid') ?? '';
    const comments = paramOrHeader(context, 'comments') ?? '';
    if (!targetUid || !clans.dismissMember(account, targetUid, comments)) {
      return { kind: 'error', code: 'NOT_AVAILABLE' };
    }
    const targetAccount = accounts.byUserId(targetUid);
    if (targetAccount) {
      profiles.update(targetAccount.userId, (saved) => clans.syncProfile(saved, targetAccount));
    }
    return { kind: 'done' };
  });
}

export function clanChangeMemberRoleAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const targetUid = strOrIntId(context, 'userid') ?? '';
    const newRole = (context.payload && intParam(context.payload, 'role')) ?? 0;
    if (!targetUid || !newRole || !clans.changeMemberRole(account, targetUid, newRole)) {
      return { kind: 'error', code: 'NOT_AVAILABLE' };
    }
    const targetAccount = accounts.byUserId(targetUid);
    if (targetAccount) {
      profiles.update(targetAccount.userId, (saved) => clans.syncProfile(saved, targetAccount));
    }
    return { kind: 'done' };
  });
}

export function clanEditBlacklistAction(accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const targetUid = strOrIntId(context, 'userid') ?? '';
    const clanId = strOrIntId(context, '_id');
    const mode = paramOrHeader(context, 'mode') ?? 'addToBlackList';
    const comments = paramOrHeader(context, 'comments') ?? '';
    const targetNick = accounts.byUserId(targetUid)?.nick ?? '';
    if (!targetUid || !clans.editBlacklist(account, clanId, targetUid, targetNick, mode === 'addToBlackList', comments)) {
      return { kind: 'error', code: 'NOT_AVAILABLE' };
    }
    return { kind: 'done' };
  });
}

export function setClanBestRewardsAction(accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    try {
      const parsed = JSON.parse(context.rawText || '{}') as { clanId?: string; bestRewards?: ClanBestReward[] };
      const clanId = parsed.clanId ?? clans.clanOfUser(account.userId)?.clan.id;
      if (clanId && Array.isArray(parsed.bestRewards)) {
        clans.setBestRewards(clanId, parsed.bestRewards);
      }
    } catch {
      // Ignore malformed optional JSON
    }
    return { kind: 'done' };
  });
}

export function setResearchClanUnitAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
  rules: ResearchRules,
): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile, account) => {
    const unit = context.payload && stringParam(context.payload, 'unit');
    if (!unit) return { ok: false, refusal: 'BAD_PARAMS' };
    const auto = (context.payload && boolParam(context.payload, 'auto')) ?? false;
    return chooseSquadronResearchTarget(profile, rules, unit, auto, clans.earnedSquadronExpOf(account.userId));
  });
}

export function flushClanExpToUnitAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
  rules: ResearchRules,
): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (_context, profile, account) =>
    flushSquadronExpToUnit(profile, rules, clans.earnedSquadronExpOf(account.userId)));
}

export function buyNotResearchedClanUnitAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
  rules: ResearchRules,
): CharActionHandler {
  return clanProfileRuleAction(profiles, accounts, clans, (context, profile) => {
    const unit = context.payload && stringParam(context.payload, 'unit');
    const offered = context.payload && priceFromPayload(context.payload);
    if (!unit || !offered) return { ok: false, refusal: 'BAD_PARAMS' };
    return buyNotResearchedSquadronUnit(profile, rules, unit, offered);
  });
}

function paramOrHeader(context: CharActionContext, name: string): string | undefined {
  return (context.payload ? stringParam(context.payload, name) : undefined) ?? context.headerParam(name);
}

function strOrIntId(context: CharActionContext, name: string): string | undefined {
  if (context.payload) {
    const param = findParam(context.payload, name)?.value;
    if (param?.type === 'string' && param.value !== '') return param.value;
    if (param?.type === 'int64') return param.value.toString();
    if (param?.type === 'int') return String(param.value);
  }
  const hdr = context.headerParam(name);
  return hdr && hdr !== '' ? hdr : undefined;
}
