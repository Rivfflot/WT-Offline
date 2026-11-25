/**
 * Char action handlers for squadron officer moderation, blacklist, and best-rewards metadata
 * (`ano_clan_*`, `cln_set_clan_best_rewards`; implementation notes; aces.exe 0x29d150, 0x29d540).
 */
import type { AccountStore } from '../../accounts/account-store.ts';
import type { ClanStore } from '../../clans/clan-store.ts';
import { ClanRole, roleCodeFromString, type ClanBestReward } from '../../clans/clan-types.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { CharActionContext, CharActionHandler } from '../char-action.ts';
import { withAccount } from './account-context.ts';
import { headerOrPayloadId, headerOrPayloadInt, headerOrPayloadString } from './payload-params.ts';

export function clanAcceptCandidateAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const targetUid = headerOrPayloadId(context, 'userid') ?? '';
    const clanId = headerOrPayloadId(context, '_id');
    const role = parseRoleParam(context) ?? ClanRole.REGULAR;
    const targetAccount = accounts.byUserId(targetUid);
    if (!targetUid || !clans.acceptCandidate(account, clanId, targetUid, targetAccount?.nick ?? `Pilot_${targetUid}`, role)) {
      return { kind: 'error', code: 'NOT_AVAILABLE' };
    }
    if (targetAccount) profiles.profileOf(targetAccount.userId);
    return { kind: 'done' };
  });
}

export function clanRejectCandidateAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const targetUid = headerOrPayloadId(context, 'userid') ?? '';
    const clanId = headerOrPayloadId(context, '_id');
    const comments = headerOrPayloadString(context, 'comments') ?? '';
    if (!targetUid || !clans.rejectCandidate(account, clanId, targetUid, comments)) {
      return { kind: 'error', code: 'NOT_AVAILABLE' };
    }
    const targetAccount = accounts.byUserId(targetUid);
    if (targetAccount) profiles.profileOf(targetAccount.userId);
    return { kind: 'done' };
  });
}

export function clanDismissMemberAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const targetUid = headerOrPayloadId(context, 'userid') ?? '';
    const comments = headerOrPayloadString(context, 'comments') ?? '';
    if (!targetUid || !clans.dismissMember(account, targetUid, comments)) {
      return { kind: 'error', code: 'NOT_AVAILABLE' };
    }
    const targetAccount = accounts.byUserId(targetUid);
    if (targetAccount) profiles.profileOf(targetAccount.userId);
    return { kind: 'done' };
  });
}

export function clanChangeMemberRoleAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  clans: ClanStore,
): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const targetUid = headerOrPayloadId(context, 'userid') ?? '';
    const newRole = parseRoleParam(context);
    if (!targetUid || newRole === undefined || !clans.changeMemberRole(account, targetUid, newRole)) {
      return { kind: 'error', code: 'NOT_AVAILABLE' };
    }
    const targetAccount = accounts.byUserId(targetUid);
    if (targetAccount) profiles.profileOf(targetAccount.userId);
    return { kind: 'done' };
  });
}

export function clanEditBlacklistAction(accounts: AccountStore, clans: ClanStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const targetUid = headerOrPayloadId(context, 'userid') ?? '';
    const clanId = headerOrPayloadId(context, '_id');
    const mode = headerOrPayloadString(context, 'mode');
    if (mode !== 'addToBlackList' && mode !== 'delFromBlackList') {
      return { kind: 'error', code: 'BAD_PARAMS' };
    }
    const comments = headerOrPayloadString(context, 'comments') ?? '';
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

/**
 * Native `0x29d150` and `0x29d540` write `role:i=<ECMR_*>` into the request DataBlock; also
 * accept role name strings in case a script caller passes `"REGULAR"` / `"OFFICER"` in headers.
 */
function parseRoleParam(context: CharActionContext): number | undefined {
  const intRole = headerOrPayloadInt(context, 'role');
  if (intRole !== undefined && intRole >= 1 && intRole <= 6) return intRole;
  const strRole = headerOrPayloadString(context, 'role');
  return strRole ? roleCodeFromString(strRole) : undefined;
}
