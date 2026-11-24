/**
 * Types for the external inventory service (`inventory-proxy`), generated itemdefs,
 * and the local GJN marketplace.
 */
import type { DecorKind } from '../game-data/datasets/decor-catalogue.ts';
import type { LocalizedText } from '../game-data/datasets/unit-names.ts';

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
  readonly gjnCost: number;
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
