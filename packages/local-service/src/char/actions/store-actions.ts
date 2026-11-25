/**
 * Store char actions:
 * - cln_get_entitlements_price_ex: returns the store catalogue BLK;
 * - cln_buy_entitlement: Golden-Eagle entitlement purchase (aces.exe 0x17a0f50 -> 0x2a1240
 *   sends `entitlement` and `costGold` in the HTTP headers, job type 5, answer applied as a
 *   full profile update). Note: `cln_buy_entitlement_and_get_reward_for_day` is not referenced
 *   anywhere in 2.61.0.37 GUI scripts and is intentionally not registered.
 */
import type { AccountStore } from '../../accounts/account-store.ts';
import { clientProfile } from '../../profile/client-profile.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import { serverTimeNow } from '../../profile/server-time.ts';
import type { ResearchRules } from '../../research/research-rules.ts';
import type { RuleOutcome } from '../../research/rule-outcome.ts';
import { buyGoldEntitlement } from '../../store/store-purchase.ts';
import type { CharActionHandler } from '../char-action.ts';
import { withAccount } from './account-context.ts';
import { intParam, stringParam } from './payload-params.ts';

export function entitlementsPriceEx(rules: ResearchRules): CharActionHandler {
  const table = rules.store.entitlementsPriceBlk();
  return () => ({ kind: 'data', blk: table });
}

export function buyEntitlementAction(profiles: PlayerProfiles, accounts: AccountStore, rules: ResearchRules): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const entitlement = context.headerParam('entitlement') ?? (context.payload ? stringParam(context.payload, 'entitlement') : undefined);
    const headerGold = context.headerParam('costGold');
    const offeredGold = headerGold !== undefined && /^\d+$/.test(headerGold)
      ? Number(headerGold)
      : (context.payload ? intParam(context.payload, 'costGold') : undefined);
    if (!entitlement) return { kind: 'error', code: 'BAD_PARAMS' };

    let outcome: RuleOutcome = { ok: false, refusal: 'BAD_PARAMS' };
    const now = serverTimeNow();
    const updated = profiles.updateWhen(account.userId, (saved) => {
      outcome = buyGoldEntitlement(saved, rules.store, entitlement, offeredGold, now);
      return outcome.ok;
    });
    if (updated) return { kind: 'data', blk: clientProfile(updated, account) };
    return { kind: 'error', code: outcome.ok ? 'BAD_PARAMS' : outcome.refusal };
  });
}
