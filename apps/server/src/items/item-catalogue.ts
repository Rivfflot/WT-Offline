/**
 * The classic items as the item rules see them: the definitions of
 * config/items.blk by name, and which of them the shop sells.
 *
 * The shop sells an item that has a price and no purchase_feature: items behind a feature
 * ("devItemShop") are only offered to accounts that have it (scripts items/itemsBase.nut
 * checkPurchaseFeature), which players do not.
 */
import type { ItemDefinition } from '../game-data/datasets/item-catalogue.ts';

/** Item types the client's item storage knows (type table aces.exe 2.61.0.37 0x72b6240) that config/items.blk uses. */
export const ITEM_TYPES = ['rateBooster', 'personalDiscounts', 'wager', 'missionOrder', 'universalSpare'] as const;

export class ItemCatalogue {
  readonly #items: ReadonlyMap<string, ItemDefinition>;
  /** The most pieces one cln_buy_item may ask for (tuning/limits.jsonc). */
  readonly maxPiecesPerPurchase: number;

  constructor(definitions: readonly ItemDefinition[], maxPiecesPerPurchase: number) {
    this.maxPiecesPerPurchase = maxPiecesPerPurchase;
    const known = new Set<string>(ITEM_TYPES);
    this.#items = new Map(definitions.filter((item) => known.has(item.type)).map((item) => [item.name, item]));
  }

  item(name: string): ItemDefinition | undefined {
    return this.#items.get(name);
  }

  /** Items the shop sells, with their price per piece. */
  forSale(): ItemDefinition[] {
    return [...this.#items.values()].filter(isForSale);
  }
}

export function isForSale(item: ItemDefinition): boolean {
  return item.purchaseFeature === undefined && (item.silverLions > 0 || item.goldenEagles > 0);
}
