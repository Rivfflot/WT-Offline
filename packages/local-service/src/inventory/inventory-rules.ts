/**
 * Rules for external inventory consumption, item recycling, generator exchanges (chest
 * opening and workshop/recycle crafting), and GJN marketplace coupon purchases
 *.
 */
import type { BlkBlock, BlkParam } from '@wto/blk';
import { grantItem } from '../items/item-grants.ts';
import type { ItemCatalogue } from '../items/item-catalogue.ts';
import { balanceOf, canAfford, pay, payGjn } from '../profile/profile-currency.ts';
import {
  consumeExternalItem,
  externalInventoryItems,
  externalItemByUid,
  grantExternalItem,
  type StoredExternalItem,
} from '../profile/profile-external-inventory.ts';
import { addOwnedVehicle, ownsVehicle } from '../profile/profile-hangar.ts';
import { ownedItem, removeItem, setItemCount } from '../profile/profile-items.ts';
import { addResource, ownsResource } from '../profile/profile-resources.ts';
import { appendUserLog, EULT_OPEN_TROPHY } from '../profile/profile-trophies-log.ts';
import { addUnlock, earnedUnlocks } from '../profile/profile-unlocks.ts';
import type { ServerTime } from '../profile/server-time.ts';
import { ACCEPTED, refused, type RuleOutcome } from '../research/rule-outcome.ts';
import type { InventoryCatalogue } from './itemdef-catalogue.ts';
import type { GeneratorDrop, InventoryItemJson } from './itemdef-types.ts';

export function toInventoryJsonList(profile: BlkBlock, accountId: string): InventoryItemJson[] {
  return externalInventoryItems(profile).map((item) => toInventoryJson(item, accountId));
}

export function toInventoryJson(item: StoredExternalItem, accountId: string): InventoryItemJson {
  return {
    itemid: item.itemId,
    itemdef: item.itemDefId,
    accountid: accountId,
    quantity: item.quantity,
    state: 'none',
    timestamp: item.timestamp,
  };
}

/** `cln_consume_inventory_item` (char_send_blk): consume coupon(s) into vehicles, decor, unlocks or items. */
export function consumeInventoryCoupon(
  profile: BlkBlock,
  catalogue: InventoryCatalogue,
  classicItems: ItemCatalogue,
  itemUid: string,
  quantity: number,
  now: ServerTime,
): RuleOutcome {
  if (quantity < 1) return refused('BAD_PARAMS');
  const held = externalItemByUid(profile, itemUid);
  if (!held || held.quantity < quantity) return refused('NOT_AVAILABLE');

  const action = catalogue.couponAction(held.itemDefId);
  if (!action) return refused('NOT_AVAILABLE');

  switch (action.kind) {
    case 'vehicle': {
      if (ownsVehicle(profile, action.unitName)) return refused('NOT_AVAILABLE');
      if (!consumeExternalItem(profile, itemUid, 1)) return refused('NOT_AVAILABLE');
      addOwnedVehicle(profile, action.unitName);
      for (const part of action.parts) addOwnedVehicle(profile, part);
      return ACCEPTED;
    }
    case 'decor': {
      if (ownsResource(profile, action.resourceKey)) return refused('NOT_AVAILABLE');
      if (!consumeExternalItem(profile, itemUid, 1)) return refused('NOT_AVAILABLE');
      addResource(profile, action.resourceKey, { silverLions: 0, goldenEagles: 0 });
      return ACCEPTED;
    }
    case 'unlock': {
      if (earnedUnlocks(profile).has(action.unlockId)) return refused('NOT_AVAILABLE');
      if (!consumeExternalItem(profile, itemUid, 1)) return refused('NOT_AVAILABLE');
      addUnlock(profile, action.unlockId);
      return ACCEPTED;
    }
    case 'classic-item': {
      const def = classicItems.item(action.itemName);
      if (!def) return refused('BAD_PARAMS');
      if (!consumeExternalItem(profile, itemUid, quantity)) return refused('NOT_AVAILABLE');
      grantItem(profile, def, action.count * quantity, now);
      return ACCEPTED;
    }
  }
}

/** `cln_multi_consume_inventory_item_json`: batch auto-consume of external items (such as classic-item wrappers). */
export function multiConsumeInventoryItems(
  profile: BlkBlock,
  catalogue: InventoryCatalogue,
  classicItems: ItemCatalogue,
  requests: ReadonlyArray<{ readonly itemId: number; readonly quantity: number }>,
  now: ServerTime,
): { readonly revertedItems: number[] } {
  const revertedItems: number[] = [];
  for (const req of requests) {
    const outcome = consumeInventoryCoupon(profile, catalogue, classicItems, String(req.itemId), req.quantity, now);
    if (!outcome.ok) revertedItems.push(req.itemId);
  }
  return { revertedItems };
}

/** `cln_inventory_purchase_item`: buy external inventory chests/items priced in GetItemPrices. */
export function purchaseExternalInventoryItem(
  profile: BlkBlock,
  catalogue: InventoryCatalogue,
  itemDefId: number,
  amount: number,
  offeredWp: number,
  offeredGold: number,
): RuleOutcome {
  if (amount < 1 || amount > 100) return refused('BAD_PARAMS');
  const unitPrice = catalogue.priceOf(itemDefId);
  if (!unitPrice) return refused('NOT_AVAILABLE');
  if (offeredWp !== unitPrice.silverLions || offeredGold !== unitPrice.goldenEagles) return refused('PRICE_CHANGED');

  const totalPrice = {
    silverLions: unitPrice.silverLions * amount,
    goldenEagles: unitPrice.goldenEagles * amount,
  };
  if (!canAfford(profile, totalPrice)) return refused('NOT_ENOUGH_MONEY');

  pay(profile, totalPrice);
  grantExternalItem(profile, itemDefId, amount);
  return ACCEPTED;
}

/** `cln_recycle_items`: convert classic profile items into external craft_part items (299000..299004). */
export function recycleClassicItems(
  profile: BlkBlock,
  classicItems: ItemCatalogue,
  requests: ReadonlyArray<{ readonly uid: string; readonly count: number }>,
): RuleOutcome {
  if (requests.length === 0) return refused('BAD_PARAMS');
  const validated: Array<{ readonly uid: string; readonly count: number; readonly remaining: number; readonly partId: number }> = [];
  const countsByUid = new Map<string, number>();

  for (const entry of requests) {
    if (!entry.uid || entry.count < 1) return refused('BAD_PARAMS');
    countsByUid.set(entry.uid, (countsByUid.get(entry.uid) ?? 0) + entry.count);
  }

  for (const [uid, count] of countsByUid) {
    const owned = ownedItem(profile, uid);
    if (!owned || owned.count < count) return refused('NOT_AVAILABLE');
    const def = classicItems.item(owned.id);
    const partId = def?.recycleItemResult;
    if (!partId) return refused('NOT_AVAILABLE');
    validated.push({ uid, count, remaining: owned.count - count, partId });
  }

  const nowIso = new Date().toISOString();
  for (const item of validated) {
    if (item.remaining <= 0) removeItem(profile, item.uid);
    else setItemCount(profile, item.uid, item.remaining);
    grantExternalItem(profile, item.partId, item.count, nowIso);
  }
  return ACCEPTED;
}

export interface ExchangeMaterialInput {
  readonly itemid: string;
  readonly itemdefid: number;
  readonly quantity: number;
}

export interface ParsedExchangeRequest {
  readonly outputItemDefId: number;
  readonly quantity: number;
  readonly materials: readonly ExchangeMaterialInput[];
}

export function parseExchangeItemsRequest(rawText: string): ParsedExchangeRequest | undefined {
  let parsed: Record<string, unknown>;
  try {
    const raw = JSON.parse(rawText) as Record<string, unknown>;
    parsed = typeof raw.data === 'object' && raw.data !== null ? (raw.data as Record<string, unknown>) : raw;
  } catch {
    return undefined;
  }
  const outputItemDefId = Number(parsed.outputitemdefid ?? 0);
  const quantity = Number(parsed.quantity ?? 1);
  const rawMaterials = Array.isArray(parsed.materials) ? parsed.materials : [];
  const materials: ExchangeMaterialInput[] = rawMaterials.flatMap((m) => {
    if (typeof m !== 'object' || m === null) return [];
    const rec = m as Record<string, unknown>;
    return [{
      itemid: String(rec.itemid ?? ''),
      itemdefid: Number(rec.itemdefid ?? 0),
      quantity: Number(rec.quantity ?? 0),
    }];
  });
  return { outputItemDefId, quantity, materials };
}

export function pickWeighted<T extends { readonly weight: number }>(entries: readonly T[]): T {
  const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = Math.random() * total;
  for (const entry of entries) {
    roll -= entry.weight;
    if (roll <= 0) return entry;
  }
  return entries[entries.length - 1]!;
}

export type ExchangeOutcome =
  | { readonly ok: true; readonly delta: InventoryItemJson[] }
  | { readonly ok: false; readonly code: string };

/** `ExchangeItems` / `cln_inventory_exchange_items`: execute a generator recipe and roll drops. */
export function exchangeInventoryItems(
  profile: BlkBlock,
  accountId: string,
  catalogue: InventoryCatalogue,
  outputItemDefId: number,
  quantity: number,
  materials: readonly ExchangeMaterialInput[],
  nowSec = Math.floor(Date.now() / 1000),
): ExchangeOutcome {
  if (quantity < 1 || quantity > 100 || materials.length === 0) return { ok: false, code: 'BAD_PARAMS' };
  const gen = catalogue.generator(outputItemDefId);
  if (!gen || gen.drops.length === 0) return { ok: false, code: 'UNKNOWN_GENERATOR' };

  // Verify materials match one of the generator's recipes scaled by quantity, and player holds them.
  const providedByDef = new Map<number, number>();
  for (const mat of materials) {
    if (!mat.itemid || mat.quantity < 1) return { ok: false, code: 'BAD_MATERIALS' };
    const held = externalItemByUid(profile, String(mat.itemid));
    if (!held || held.itemDefId !== Number(mat.itemdefid) || held.quantity < mat.quantity) {
      return { ok: false, code: 'NOT_ENOUGH_ITEMS' };
    }
    providedByDef.set(held.itemDefId, (providedByDef.get(held.itemDefId) ?? 0) + mat.quantity);
  }

  const matchesRecipe = gen.recipes.some((recipe) =>
    recipe.components.length === providedByDef.size
    && recipe.components.every((comp) => providedByDef.get(comp.itemdefId) === comp.quantity * quantity));
  if (!matchesRecipe) return { ok: false, code: 'RECIPE_MISMATCH' };

  const nowIso = new Date(nowSec * 1000).toISOString();
  const deltaByUid = new Map<string, InventoryItemJson>();

  for (const mat of materials) {
    const uid = String(mat.itemid);
    const consumed = consumeExternalItem(profile, uid, mat.quantity, nowIso);
    if (!consumed) return { ok: false, code: 'NOT_ENOUGH_ITEMS' };
    deltaByUid.set(uid, {
      itemid: uid,
      itemdef: consumed.itemDefId,
      accountid: accountId,
      quantity: consumed.remaining,
      state: 'none',
      timestamp: nowIso,
    });
  }

  for (let i = 0; i < quantity; i += 1) {
    const dropDefId = pickWeighted<GeneratorDrop>(gen.drops).itemdefId;
    const granted = grantExternalItem(profile, dropDefId, 1, nowIso);
    deltaByUid.set(granted.itemId, toInventoryJson(granted, accountId));

    if (gen.isChestGenerator && gen.chestItemdefId !== undefined) {
      const logParams: BlkParam[] = [
        { name: 'id', value: { type: 'string', value: 'trophyFromInventory' } },
        { name: 'fromInventory', value: { type: 'bool', value: true } },
        { name: 'itemDefId', value: { type: 'int', value: gen.chestItemdefId } },
        { name: 'itemId', value: { type: 'int', value: Number(granted.itemId) } },
        { name: 'item', value: { type: 'int', value: dropDefId } },
        { name: 'count', value: { type: 'int', value: 1 } },
      ];
      appendUserLog(profile, { type: EULT_OPEN_TROPHY, timeSec: nowSec, bodyParams: logParams });
    }
  }

  return { ok: true, delta: [...deltaByUid.values()] };
}

export type MarketBuyOutcome =
  | { readonly ok: true; readonly item: StoredExternalItem }
  | { readonly ok: false; readonly reason: 'NOT_FOUND' | 'NOT_ENOUGH_GJN' };

export function buyMarketplaceCoupon(
  profile: BlkBlock,
  catalogue: InventoryCatalogue,
  itemdefId: number,
  quantity = 1,
): MarketBuyOutcome {
  const listing = catalogue.marketplaceListing(itemdefId);
  if (!listing || quantity < 1 || quantity > 20) return { ok: false, reason: 'NOT_FOUND' };
  const totalCost = listing.gjnCost * quantity;
  if (balanceOf(profile).gjn < totalCost) return { ok: false, reason: 'NOT_ENOUGH_GJN' };

  payGjn(profile, totalCost);
  const item = grantExternalItem(profile, itemdefId, quantity);
  return { ok: true, item };
}
