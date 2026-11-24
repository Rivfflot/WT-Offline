/** Char action names mapped to their handlers (full list of names: research-data/char_actions_37.json). */
import type { AccountStore } from '../../accounts/account-store.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { ResearchRules } from '../../research/research-rules.ts';
import type { CharActionHandler } from '../char-action.ts';
import { acceptEula } from './agreement-actions.ts';
import { bulkTrainCrews, trainCrew } from './crew-actions.ts';
import { buyUnlockAction } from './unlock-actions.ts';
import { buyAllModificationsAction, buyModificationAction, buySparesAction, buyWeaponsAction, enableModificationsAction } from './modification-actions.ts';
import { purchaseSkillPointsAction, specializeCrewAction, upgradeCrewAction } from './crew-skill-actions.ts';
import { savePilotAppearanceAction, saveShowcaseAction, selectTitleAction, showcasesAction, usersTerseInfoAction } from './player-card-actions.ts';
import { buyResourceAction } from './decor-actions.ts';
import { saveDecorLayoutsAction } from './decor-layout-actions.ts';
import { entitlementsFull, initialMeta, legacyUserData } from './online-init-actions.ts';
import { priceEx } from './price-actions.ts';
import { buyAircraft, buySlot } from './purchase-actions.ts';
import { convertExp, resetResearchable, setResearchable } from './research-actions.ts';
import { setStartingInfo } from './starting-info-actions.ts';
import { activateBoosterAction, activateDiscountAction, applySpareItemAction, buyItemAction, startWagerAction } from './item-actions.ts';
import {
  buyTrophyAction,
  consumeInventoryItemAction,
  inventoryExchangeAction,
  multiConsumeInventoryItemsAction,
  purchaseInventoryItemAction,
  recycleItemsAction,
} from './inventory-actions.ts';
import { buyEntitlementAction, entitlementsPriceEx } from './store-actions.ts';

export interface ActionDependencies {
  readonly profiles: PlayerProfiles;
  readonly accounts: AccountStore;
  readonly research: ResearchRules;
  readonly notifyInventoryChanged?: () => void;
}

export function actionTable(deps: ActionDependencies): ReadonlyMap<string, CharActionHandler> {
  const notifyInventory = deps.notifyInventoryChanged ?? (() => {});
  return new Map<string, CharActionHandler>([
    ['cln_get_initial_meta', initialMeta()],
    ['cln_upd_entitlements_full', entitlementsFull(deps.profiles, deps.accounts)],
    ['cln_legacy_get_userdata', legacyUserData(deps.profiles, deps.accounts)],
    ['cln_accept_eula', acceptEula(deps.profiles, deps.accounts)],
    ['cln_set_starting_info', setStartingInfo(deps.profiles, deps.accounts)],
    ['cln_bulk_train_aircraft', bulkTrainCrews(deps.profiles, deps.accounts, deps.research)],
    ['cln_train_aircraft', trainCrew(deps.profiles, deps.accounts, deps.research)],
    ['cln_set_researchable', setResearchable(deps.profiles, deps.accounts, deps.research)],
    ['cln_reset_researchable', resetResearchable(deps.profiles, deps.accounts, deps.research)],
    ['cln_convert_exp', convertExp(deps.profiles, deps.accounts, deps.research)],
    ['cln_buy_aircraft', buyAircraft(deps.profiles, deps.accounts, deps.research)],
    ['cln_buy_slot', buySlot(deps.profiles, deps.accounts, deps.research)],
    ['cln_get_price_ex', priceEx(deps.research)],
    ['cln_buy_modification', buyModificationAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_buy_all_modification', buyAllModificationsAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_buy_spare_aircrafts', buySparesAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_buy_unlock', buyUnlockAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_buy_weapon', buyWeaponsAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_enable_modifications', enableModificationsAction(deps.profiles, deps.accounts)],
    ['cln_upgrade_crew', upgradeCrewAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_purchase_skill_points', purchaseSkillPointsAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_specialize_crew', specializeCrewAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_select_title', selectTitleAction(deps.profiles, deps.accounts)],
    ['cln_save_pilot_appearance', savePilotAppearanceAction(deps.profiles, deps.accounts)],
    ['cln_get_users_terse_info', usersTerseInfoAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_save_profile_showcase', saveShowcaseAction(deps.profiles, deps.accounts)],
    ['cln_get_showcases', showcasesAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_buy_resource', buyResourceAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_save_decals', saveDecorLayoutsAction(deps.profiles, deps.accounts, 'decals')],
    ['cln_save_attachables', saveDecorLayoutsAction(deps.profiles, deps.accounts, 'attachables')],
    ['cln_buy_item', buyItemAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_set_current_booster', activateBoosterAction(deps.profiles, deps.accounts)],
    ['cln_set_current_personal_discount', activateDiscountAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_set_current_wager', startWagerAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_apply_spare_item', applySpareItemAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_get_entitlements_price_ex', entitlementsPriceEx(deps.research)],
    ['cln_buy_entitlement', buyEntitlementAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_buy_entitlement_and_get_reward_for_day', buyEntitlementAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_consume_inventory_item', consumeInventoryItemAction(deps.profiles, deps.accounts, deps.research, notifyInventory)],
    ['cln_multi_consume_inventory_item_json', multiConsumeInventoryItemsAction(deps.profiles, deps.accounts, deps.research, notifyInventory)],
    ['cln_inventory_purchase_item', purchaseInventoryItemAction(deps.profiles, deps.accounts, deps.research, notifyInventory)],
    ['cln_recycle_items', recycleItemsAction(deps.profiles, deps.accounts, deps.research, notifyInventory)],
    ['cln_inventory_exchange_items', inventoryExchangeAction(deps.profiles, deps.accounts, deps.research)],
    ['cln_buy_trophy', buyTrophyAction(deps.profiles, deps.accounts, deps.research)],
  ]);
}
