/**
 * Char actions for external inventory, item recycling, and classic trophies
 *:
 * - cln_consume_inventory_item             itemId:i quantity:i -> full profile
 * - cln_multi_consume_inventory_item_json  text BLK items{ item{ itemId:i quantity:i } } -> JSON {"revertedItems":[]}
 * - cln_inventory_purchase_item            key:t itemDefId:i wpCost:i goldCost:i [amount:i] -> full profile
 * - cln_recycle_items                      items{ item{ itemId:t [count:i] } } -> full profile
 * - cln_inventory_exchange_items           JSON { outputitemdefid, quantity, materials } -> JSON item_json delta
 * - cln_buy_trophy                         name:t index:i cost:i costGold:i -> full profile
 */
import type { BlkBlock } from '@wto/blk';
import type { AccountStore } from '../../accounts/account-store.ts';
import {
  consumeInventoryCoupon,
  exchangeInventoryItems,
  multiConsumeInventoryItems,
  purchaseExternalInventoryItem,
  recycleClassicItems,
  type ExchangeItemDelta,
} from '../../inventory/inventory-rules.ts';
import { deltaToInventoryJson, parseExchangeItemsRequest } from '../../inventory/inventory-wire.ts';
import type { InventoryCatalogue } from '../../inventory/itemdef-catalogue.ts';
import { buyTrophy, type TrophyCatalogue } from '../../inventory/trophy-catalogue.ts';
import type { ItemCatalogue } from '../../items/item-catalogue.ts';
import { clientProfile } from '../../profile/client-profile.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import { serverTimeNow } from '../../profile/server-time.ts';
import type { RuleOutcome } from '../../research/rule-outcome.ts';
import type { CharActionHandler } from '../char-action.ts';
import { withAccount } from './account-context.ts';
import { intParam, stringParam } from './payload-params.ts';
import { ruleAction } from './rule-answer.ts';

function profileRuleWithNotify(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  notifyInventoryChanged: () => void,
  fromPayload: (payload: BlkBlock) => ((profile: BlkBlock) => RuleOutcome) | undefined,
): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const rule = context.payload && fromPayload(context.payload);
    if (!rule) return { kind: 'error', code: 'BAD_PARAMS' };
    let outcome: RuleOutcome = { ok: false, refusal: 'BAD_PARAMS' };
    const saved = profiles.updateWhen(account.userId, (profile) => {
      outcome = rule(profile);
      return outcome.ok;
    });
    if (!saved) return { kind: 'error', code: outcome.ok ? 'BAD_PARAMS' : outcome.refusal };
    notifyInventoryChanged();
    return { kind: 'data', blk: clientProfile(saved, account) };
  });
}

export function consumeInventoryItemAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  inventory: InventoryCatalogue,
  items: ItemCatalogue,
  notifyInventoryChanged: () => void,
): CharActionHandler {
  return profileRuleWithNotify(profiles, accounts, notifyInventoryChanged, (payload) => {
    const itemId = intParam(payload, 'itemId');
    const quantity = intParam(payload, 'quantity') ?? 1;
    if (itemId === undefined) return undefined;
    return (profile) => consumeInventoryCoupon(profile, inventory, items, String(itemId), quantity, serverTimeNow());
  });
}

export function purchaseInventoryItemAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  inventory: InventoryCatalogue,
  notifyInventoryChanged: () => void,
): CharActionHandler {
  return profileRuleWithNotify(profiles, accounts, notifyInventoryChanged, (payload) => {
    const itemDefId = intParam(payload, 'itemDefId');
    if (itemDefId === undefined) return undefined;
    const amount = intParam(payload, 'amount') ?? 1;
    const wpCost = intParam(payload, 'wpCost') ?? 0;
    const goldCost = intParam(payload, 'goldCost') ?? 0;
    return (profile) => purchaseExternalInventoryItem(profile, inventory, itemDefId, amount, wpCost, goldCost);
  });
}

export function recycleItemsAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  items: ItemCatalogue,
  notifyInventoryChanged: () => void,
): CharActionHandler {
  return profileRuleWithNotify(profiles, accounts, notifyInventoryChanged, (payload) => {
    const itemsBlock = payload.blocks.find((b) => b.name === 'items');
    if (!itemsBlock) return undefined;
    const requests = itemsBlock.blocks
      .filter((b) => b.name === 'item')
      .map((b) => ({
        uid: stringParam(b, 'itemId') ?? '',
        count: intParam(b, 'count') ?? 1,
      }));
    if (requests.length === 0) return undefined;
    return (profile) => recycleClassicItems(profile, items, requests);
  });
}

export function multiConsumeInventoryItemsAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  inventory: InventoryCatalogue,
  items: ItemCatalogue,
  notifyInventoryChanged: () => void,
): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const requests = parseMultiConsumeItems(context.payload, context.rawText);
    if (requests.length === 0) return { kind: 'json', data: { revertedItems: [] } };

    let revertedItems: number[] = [];
    profiles.update(account.userId, (saved) => {
      const res = multiConsumeInventoryItems(saved, inventory, items, requests, serverTimeNow());
      revertedItems = res.revertedItems;
    });
    notifyInventoryChanged();
    return { kind: 'json', data: { revertedItems } };
  });
}

export function inventoryExchangeAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  inventory: InventoryCatalogue,
): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const parsed = parseExchangeItemsRequest(context.rawText);
    if (!parsed) return { kind: 'error', code: 'BAD_JSON' };

    let delta: ExchangeItemDelta[] | undefined;
    let errorCode = 'EXCHANGE_FAILED';
    profiles.updateWhen(account.userId, (saved) => {
      const res = exchangeInventoryItems(
        saved,
        inventory,
        parsed.outputItemDefId,
        parsed.quantity,
        parsed.materials,
      );
      if (!res.ok) {
        errorCode = res.code;
        return false;
      }
      delta = res.delta;
      return true;
    });
    if (!delta) return { kind: 'error', code: errorCode };
    return { kind: 'json', data: { response: { item_json: deltaToInventoryJson(delta, account.userId) } } };
  });
}

export function buyTrophyAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  trophies: TrophyCatalogue,
  items: ItemCatalogue,
): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => {
    const name = stringParam(payload, 'name');
    if (!name) return undefined;
    const cost = intParam(payload, 'cost') ?? 0;
    const costGold = intParam(payload, 'costGold') ?? 0;
    return (profile) => buyTrophy(profile, trophies, items, name, cost, costGold, serverTimeNow());
  });
}

function parseMultiConsumeItems(
  blk: BlkBlock | undefined,
  rawText: string,
): Array<{ readonly itemId: number; readonly quantity: number }> {
  const fromBlk = blk?.blocks.find((b) => b.name === 'items');
  if (fromBlk) {
    return fromBlk.blocks
      .filter((b) => b.name === 'item')
      .flatMap((b) => {
        const itemId = intParam(b, 'itemId');
        const quantity = intParam(b, 'quantity') ?? 1;
        return itemId !== undefined && quantity > 0 ? [{ itemId, quantity }] : [];
      });
  }

  // `DataBlock.formatAsString()` emits `item{\n  itemId:i=1\n  quantity:i=1\n}` text blocks.
  const results: Array<{ readonly itemId: number; readonly quantity: number }> = [];
  const blockRegex = /item\s*\{([^}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(rawText)) !== null) {
    const body = match[1] ?? '';
    const idMatch = /itemId:i\s*=\s*(\d+)/.exec(body);
    const qtyMatch = /quantity:i\s*=\s*(\d+)/.exec(body);
    if (idMatch) {
      const itemId = Number(idMatch[1]);
      const quantity = qtyMatch ? Number(qtyMatch[1]) : 1;
      if (Number.isSafeInteger(itemId) && quantity > 0) results.push({ itemId, quantity });
    }
  }
  return results;
}
