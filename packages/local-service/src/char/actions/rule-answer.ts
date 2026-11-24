/**
 * Actions that run one rule on the player's profile and answer the whole updated profile
 * (job types the client applies as profile updates, implementation notes). A refused
 * rule changes nothing and answers "!ERROR:<refusal>".
 */
import type { BlkBlock } from '@wto/blk';
import type { AccountStore } from '../../accounts/account-store.ts';
import { clientProfile } from '../../profile/client-profile.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { RuleOutcome } from '../../research/rule-outcome.ts';
import type { CharActionHandler } from '../char-action.ts';
import { withAccount } from './account-context.ts';

/** Read the request into a rule (undefined: malformed request), run it, answer the outcome. */
export function ruleAction(profiles: PlayerProfiles, accounts: AccountStore,
                           readRequest: (payload: BlkBlock) => ((profile: BlkBlock) => RuleOutcome) | undefined): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const rule = context.payload && readRequest(context.payload);
    if (!rule) return { kind: 'error', code: 'BAD_PARAMS' };
    let outcome: RuleOutcome = { ok: false, refusal: 'BAD_PARAMS' };
    const profile = profiles.updateWhen(account.userId, (saved) => {
      outcome = rule(saved);
      return outcome.ok;
    });
    if (profile) return { kind: 'data', blk: clientProfile(profile, account) };
    return { kind: 'error', code: outcome.ok ? 'BAD_PARAMS' : outcome.refusal };
  });
}
