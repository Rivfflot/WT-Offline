/**
 * Classic item actions. All are sent with char_send_blk (job type
 * 13), so each answers the whole profile.
 *
 * cln_buy_item                        name:t count:i cost:i costGold:i
 * cln_set_current_booster             name:t (uid)
 * cln_set_current_personal_discount   name:t (uid)
 * cln_set_current_wager               name:t (uid) wager:i
 * cln_apply_spare_item                uid:t unit:t useItemsCount:i
 */
import type { AccountStore } from '../../accounts/account-store.ts';
import { activateBooster, activateDiscount, startWager } from '../../items/item-activation.ts';
import type { ItemCatalogue } from '../../items/item-catalogue.ts';
import { buyItem } from '../../items/item-purchase.ts';
import { applyUniversalSpares } from '../../items/universal-spares.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import { serverTimeNow } from '../../profile/server-time.ts';
import type { TechTree } from '../../research/tech-tree.ts';
import type { CharActionHandler } from '../char-action.ts';
import { intParam, stringParam } from './payload-params.ts';
import { ruleAction } from './rule-answer.ts';

export function buyItemAction(profiles: PlayerProfiles, accounts: AccountStore, items: ItemCatalogue): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const name = stringParam(payload, 'name');
    const pieces = intParam(payload, 'count');
    if (name === undefined || pieces === undefined) return undefined;
    const offered = { silverLions: intParam(payload, 'cost') ?? 0, goldenEagles: intParam(payload, 'costGold') ?? 0 };
    return (profile) => buyItem(profile, items, name, pieces, offered, serverTimeNow());
  });
}

export function activateBoosterAction(profiles: PlayerProfiles, accounts: AccountStore): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const uid = stringParam(payload, 'name');
    if (uid === undefined) return undefined;
    return (profile) => activateBooster(profile, uid);
  });
}

export function activateDiscountAction(profiles: PlayerProfiles, accounts: AccountStore, items: ItemCatalogue): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const uid = stringParam(payload, 'name');
    if (uid === undefined) return undefined;
    return (profile) => activateDiscount(profile, items, uid, serverTimeNow());
  });
}

export function startWagerAction(profiles: PlayerProfiles, accounts: AccountStore, items: ItemCatalogue): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const uid = stringParam(payload, 'name');
    const stake = intParam(payload, 'wager');
    if (uid === undefined || stake === undefined) return undefined;
    return (profile) => startWager(profile, items, uid, stake);
  });
}

export function applySpareItemAction(profiles: PlayerProfiles, accounts: AccountStore, items: ItemCatalogue, techTree: TechTree): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const uid = stringParam(payload, 'uid');
    const vehicle = stringParam(payload, 'unit');
    const pieces = intParam(payload, 'useItemsCount');
    if (uid === undefined || vehicle === undefined || pieces === undefined) return undefined;
    return (profile) => applyUniversalSpares(profile, items, techTree, uid, vehicle, pieces);
  });
}
