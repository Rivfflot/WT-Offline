/**
 * Char action handlers for squadron officer moderation, blacklist, and best-rewards metadata
 * (`ano_clan_*`, `cln_set_clan_best_rewards`; implementation notes).
 */
import type { AccountStore } from '../../accounts/account-store.ts';
import type { ClanStore } from '../../clans/clan-store.ts';
import type { ClanBestReward } from '../../clans/clan-types.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { CharActionHandler } from '../char-action.ts';
import { withAccount } from './account-context.ts';
import { clanParamOrHeader, clanStrOrIntId } from './clan-actions.ts';
import { intParam } from './payload-params.ts';

export function clanAcceptCandidateAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const targetUid = clanStrOrIntId(context, 'userid') ?? '';
    const clanId = clanStrOrIntId(context, '_id');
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
    const targetUid = clanStrOrIntId(context, 'userid') ?? '';
    const clanId = clanStrOrIntId(context, '_id');
    const comments = clanParamOrHeader(context, 'comments') ?? '';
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
    const targetUid = clanStrOrIntId(context, 'userid') ?? '';
    const comments = clanParamOrHeader(context, 'comments') ?? '';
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
    const targetUid = clanStrOrIntId(context, 'userid') ?? '';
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
    const targetUid = clanStrOrIntId(context, 'userid') ?? '';
    const clanId = clanStrOrIntId(context, '_id');
    const mode = clanParamOrHeader(context, 'mode') ?? 'addToBlackList';
    const comments = clanParamOrHeader(context, 'comments') ?? '';
    const targetNick = accounts.byUserId(targetUid)?.nick ?? '';
    if (!targetUid || !clans.editBlacklist(account, clanId, targetUid, targetNick, mode === 'addToBlackList', comments)) {
      return { kind: 'error', code: 'NOT_AVAILABLE' };
    }
    return { kind: 'done' };
  });
}

export function setClanBestRewardsAction(accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    let parsed: { clanId?: string; bestRewards?: ClanBestReward[] };
    try {
      parsed = JSON.parse(context.rawText || '{}') as { clanId?: string; bestRewards?: ClanBestReward[] };
    } catch {
      return { kind: 'error', code: 'BAD_JSON' };
    }
    const clanId = parsed.clanId ?? clans.clanOfUser(account.userId)?.clan.id;
    if (!clanId || !Array.isArray(parsed.bestRewards) || !clans.setBestRewards(clanId, account.userId, parsed.bestRewards)) {
      return { kind: 'error', code: 'NOT_AVAILABLE' };
    }
    return { kind: 'done' };
  });
}
