/**
 * Buying unlocks. cln_buy_unlock is sent with charSendBlk (job type
 * 13), so the answer is the whole profile.
 *
 * cln_buy_unlock (scripts unlocks/unlocksAction.nut buyUnlockImpl; ship flags from
 * customization/decoratorAcquire.nut, icons from chooseImage.nut, awards, smokes...):
 *   name:t       the unlock
 *   unitName:t   the vehicle in the hangar (flags); not needed to buy
 *   wpCost:i goldCost:i
 */
import type { AccountStore } from '../../accounts/account-store.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { ResearchRules } from '../../research/research-rules.ts';
import { buyUnlock } from '../../unlocks/unlock-purchase.ts';
import type { CharActionHandler } from '../char-action.ts';
import { intParam, stringParam } from './payload-params.ts';
import { ruleAction } from './rule-answer.ts';

export function buyUnlockAction(profiles: PlayerProfiles, accounts: AccountStore, rules: ResearchRules): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const name = stringParam(payload, 'name');
    if (name === undefined) return undefined;
    const offered = { silverLions: intParam(payload, 'wpCost') ?? 0, goldenEagles: intParam(payload, 'goldCost') ?? 0 };
    return (profile) => buyUnlock(profile, rules.unlocks, name, offered);
  });
}
