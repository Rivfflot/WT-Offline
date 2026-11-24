/**
 * Buying decorations. cln_buy_resource is sent with char_send_blk (job
 * type 13), so the answer is the whole profile.
 *
 * cln_buy_resource (scripts customization/decoratorAcquire.nut buyResourceImpl):
 *   name:t   the skin, decal or attachable
 *   type:t   skin | decal | attachable
 *   unitName:t   the vehicle (skins)
 *   cost:i costGold:i
 */
import type { AccountStore } from '../../accounts/account-store.ts';
import { buyDecoration, decorKey, isDecorKind } from '../../decor/decor-purchase.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { ResearchRules } from '../../research/research-rules.ts';
import type { CharActionHandler } from '../char-action.ts';
import { intParam, stringParam } from './payload-params.ts';
import { ruleAction } from './rule-answer.ts';

export function buyResourceAction(profiles: PlayerProfiles, accounts: AccountStore, rules: ResearchRules): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const name = stringParam(payload, 'name');
    const type = stringParam(payload, 'type');
    if (name === undefined || type === undefined || !isDecorKind(type)) return undefined;
    const key = decorKey(type, name, stringParam(payload, 'unitName') ?? '');
    const offered = { silverLions: intParam(payload, 'cost') ?? 0, goldenEagles: intParam(payload, 'costGold') ?? 0 };
    return (profile) => buyDecoration(profile, rules.decor, type, key, offered);
  });
}
