/**
 * Types and shared definition builder for the external inventory service (`inventory-proxy`),
 * generated itemdefs, and the local GJN marketplace.
 */
import type { DecorKind } from '../game-data/datasets/decor-catalogue.ts';
import type { LocalizedText } from '../game-data/datasets/unit-names.ts';

export const DEFAULT_ITEMDEF_TIMESTAMP = '2026-01-01T00:00:00Z';

export const QUALITY_COLORS: Readonly<Record<number, string>> = {
  1: '',
  2: '45aacc',
  3: '5599ff',
  4: 'aa66ff',
  5: 'dd8833',
};

/** Exact schema validated by scripts/inventory/inventoryClient.nut `validateResponseData.item_json`. */
export interface InventoryItemJson {
  readonly itemid: string;
  readonly itemdef: number;
  readonly accountid: string;
  readonly quantity: number;
  readonly state: string;
  readonly timestamp: string;
}

/** Exact schema validated by scripts/inventory/inventoryClient.nut `validateResponseData.itemdef_json`. */
export interface ItemDefRecord {
  readonly itemdefid: number;
  readonly type: 'item' | 'generator' | 'bundle' | 'delayedexchange';
  readonly Timestamp: string;
  readonly marketable: boolean;
  readonly exchange: string;
  readonly used_to_create: string;
  readonly market_hash_name: string;
  readonly background_color: string;
  readonly name_color: string;
  readonly item_quality: number;
  readonly meta: string;
  readonly tags: string;
  readonly icon_url: string;
  readonly icon_url_large: string;
  readonly bundle: string;
  readonly name: string;
  readonly name_english: string;
  readonly description: string;
  readonly description_english: string;
}

export interface LocalizedItemDef {
  readonly itemdefId: number;
  readonly base: Omit<ItemDefRecord, 'name' | 'description'>;
  readonly name: LocalizedText;
  readonly description: LocalizedText;
}

export type CouponAction =
  | { readonly kind: 'vehicle'; readonly unitName: string; readonly parts: readonly string[] }
  | { readonly kind: 'decor'; readonly decorKind: DecorKind; readonly resourceKey: string }
  | { readonly kind: 'unlock'; readonly unlockId: string }
  | { readonly kind: 'classic-item'; readonly itemName: string; readonly count: number };

export type MarketplaceCategory = 'vehicle' | 'skin' | 'decal' | 'attachable' | 'unlock';

export interface MarketplaceListing {
  readonly itemdefId: number;
  readonly marketHashName: string;
  readonly category: MarketplaceCategory;
  readonly gjnCostCents: number;
  readonly quality: number;
  readonly nameColor: string;
  readonly title: LocalizedText;
  readonly subtitle: LocalizedText;
  readonly country?: string;
  readonly unitClass?: string;
  readonly rank?: number;
  readonly targetKey: string;
}

export interface GeneratorDrop {
  readonly itemdefId: number;
  readonly weight: number;
}

export interface ExternalItemPrice {
  readonly itemdefId: number;
  readonly silverLions: number;
  readonly goldenEagles: number;
}

export interface GeneratorRecipe {
  readonly components: ReadonlyArray<{ readonly itemdefId: number; readonly quantity: number }>;
}

export interface GeneratorDefinition {
  readonly itemdefId: number;
  readonly isChestGenerator: boolean;
  readonly chestItemdefId?: number;
  readonly recipes: readonly GeneratorRecipe[];
  readonly drops: readonly GeneratorDrop[];
}

export type PartialItemDefFields = Partial<
  Omit<ItemDefRecord, 'itemdefid' | 'name' | 'name_english' | 'description' | 'description_english'>
> & {
  readonly type: ItemDefRecord['type'];
  readonly tags: string;
  readonly icon_url: string;
};

export function makeLocalizedItemDef(
  itemdefId: number,
  partial: PartialItemDefFields,
  name: LocalizedText,
  description: LocalizedText,
): LocalizedItemDef {
  return {
    itemdefId,
    base: {
      itemdefid: itemdefId,
      type: partial.type,
      Timestamp: partial.Timestamp ?? DEFAULT_ITEMDEF_TIMESTAMP,
      marketable: partial.marketable ?? false,
      exchange: partial.exchange ?? '',
      used_to_create: partial.used_to_create ?? '',
      market_hash_name: partial.market_hash_name ?? '',
      background_color: partial.background_color ?? '',
      name_color: partial.name_color ?? '',
      item_quality: partial.item_quality ?? 1,
      meta: partial.meta ?? '',
      tags: partial.tags,
      icon_url: partial.icon_url,
      icon_url_large: partial.icon_url_large ?? partial.icon_url,
      bundle: partial.bundle ?? '',
      name_english: name.en,
      description_english: description.en,
    },
    name,
    description,
  };
}
