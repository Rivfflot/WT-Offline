/**
 * Lookup catalogue assembling generated external inventory item definitions (`GetItemDefsClient`),
 * item shop prices (`GetItemPrices`), generator drop tables (`GetItemDefChances` & `ExchangeItems`),
 * and GJN marketplace listings from category-specific builders.
 */
import type { ExternalItemSources } from '../game-data/datasets/external-item-sources.ts';
import type { ItemDefinition } from '../game-data/datasets/item-catalogue.ts';
import type { LocalizedText } from '../game-data/datasets/unit-names.ts';
import type { CatalogueVehicle } from '../game-data/datasets/vehicle-catalogue.ts';
import { buildSupplyChests } from './chest-defs.ts';
import type { MarketplaceTuning } from './marketplace-tuning.ts';
import type { RecyclingTuning } from './recycling-tuning.ts';
import type { SupplyChestTuning } from './supply-chest-tuning.ts';
import { buildCosmeticCoupons } from './coupons/cosmetic-coupons.ts';
import { buildVehicleCoupons } from './coupons/vehicle-coupons.ts';
import {
  DEFAULT_ITEMDEF_TIMESTAMP,
  type CouponAction,
  type ExternalItemPrice,
  type GeneratorDefinition,
  type GeneratorRecipe,
  type ItemDefRecord,
  type LocalizedItemDef,
  type MarketplaceListing,
} from './itemdef-types.ts';
import { buildRecyclingDefs } from './recycling-defs.ts';

export type { ExternalItemPrice, GeneratorDefinition, GeneratorRecipe };

/** The tuning the external inventory is generated with. */
export interface InventoryTuning {
  readonly marketplace: MarketplaceTuning;
  readonly supplyChests: SupplyChestTuning;
  readonly recycling: RecyclingTuning;
}

export class InventoryCatalogue {
  readonly #defs = new Map<number, LocalizedItemDef>();
  readonly #coupons = new Map<number, CouponAction>();
  readonly #prices = new Map<number, ExternalItemPrice>();
  readonly #generators = new Map<number, GeneratorDefinition>();
  readonly #marketListings: MarketplaceListing[] = [];
  readonly #marketById = new Map<number, MarketplaceListing>();

  constructor(
    vehicles: readonly CatalogueVehicle[],
    unitNames: Readonly<Record<string, LocalizedText>>,
    sources: ExternalItemSources,
    classicItems: readonly ItemDefinition[],
    tuning: InventoryTuning,
  ) {
    const vehicleCoupons = buildVehicleCoupons(vehicles, unitNames, tuning.marketplace);
    const cosmeticCoupons = buildCosmeticCoupons(sources, tuning.marketplace);
    const recycling = buildRecyclingDefs(classicItems, tuning.recycling);
    const chests = buildSupplyChests({
      wrappersByPart: recycling.wrappersByPart,
      skinCouponIds: cosmeticCoupons.skinCouponIds,
      decalCouponIds: cosmeticCoupons.decalCouponIds,
      attachableCouponIds: cosmeticCoupons.attachableCouponIds,
      sortedMarketVehicles: vehicleCoupons.sortedVehicles,
    }, tuning.supplyChests);

    for (const def of [...vehicleCoupons.defs, ...cosmeticCoupons.defs, ...recycling.defs, ...chests.defs]) {
      this.#defs.set(def.itemdefId, def);
    }
    for (const stub of cosmeticCoupons.workshopStubs) {
      if (!this.#defs.has(stub.itemdefId)) this.#defs.set(stub.itemdefId, stub);
    }
    for (const [id, action] of [...vehicleCoupons.coupons, ...cosmeticCoupons.coupons, ...recycling.coupons]) {
      this.#coupons.set(id, action);
    }
    for (const price of chests.prices) {
      this.#prices.set(price.itemdefId, price);
    }
    for (const gen of [...recycling.generators, ...chests.generators]) {
      this.#generators.set(gen.itemdefId, gen);
    }
    for (const listing of [...vehicleCoupons.listings, ...cosmeticCoupons.listings]) {
      this.#marketListings.push(listing);
      this.#marketById.set(listing.itemdefId, listing);
    }
  }

  itemDef(itemdefId: number, language = 'english'): ItemDefRecord {
    const entry = this.#defs.get(itemdefId);
    if (!entry) return fallbackItemDef(itemdefId);
    const useZh = isChineseLanguage(language);
    return {
      ...entry.base,
      name: useZh ? entry.name.zh : entry.name.en,
      description: useZh ? entry.description.zh : entry.description.en,
    };
  }

  itemDefs(ids: readonly number[], language = 'english'): ItemDefRecord[] {
    const unique = [...new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0))];
    return unique.map((id) => this.itemDef(id, language));
  }

  couponAction(itemdefId: number): CouponAction | undefined {
    return this.#coupons.get(itemdefId);
  }

  priceOf(itemdefId: number): ExternalItemPrice | undefined {
    return this.#prices.get(itemdefId);
  }

  pricesForCurrency(currency: 'WTE' | 'WTS'): Array<{ readonly itemdefid: number; readonly price: number }> {
    const out: Array<{ readonly itemdefid: number; readonly price: number }> = [];
    for (const entry of this.#prices.values()) {
      const price = currency === 'WTE' ? entry.goldenEagles : entry.silverLions;
      if (price > 0) out.push({ itemdefid: entry.itemdefId, price });
    }
    return out;
  }

  generator(generatorId: number): GeneratorDefinition | undefined {
    return this.#generators.get(generatorId);
  }

  chancesForGenerator(generatorId: number): Array<{ readonly drop: number; readonly prob: number }> | undefined {
    const gen = this.#generators.get(generatorId);
    if (!gen || gen.drops.length === 0) return undefined;
    const total = gen.drops.reduce((sum, d) => sum + d.weight, 0);
    if (total <= 0) return undefined;
    return gen.drops.map((d) => ({ drop: d.itemdefId, prob: Number((d.weight / total).toFixed(6)) }));
  }

  marketplaceListings(): readonly MarketplaceListing[] {
    return this.#marketListings;
  }

  marketplaceListing(itemdefId: number): MarketplaceListing | undefined {
    return this.#marketById.get(itemdefId);
  }

  hasItemDef(itemdefId: number): boolean {
    return this.#defs.has(itemdefId);
  }
}

function isChineseLanguage(lang: string): boolean {
  const lower = lang.toLowerCase();
  return lower.includes('chinese') || lower.includes('zh');
}

function fallbackItemDef(itemdefid: number): ItemDefRecord {
  return {
    itemdefid,
    type: 'item',
    Timestamp: DEFAULT_ITEMDEF_TIMESTAMP,
    marketable: false,
    exchange: '',
    used_to_create: '',
    market_hash_name: '',
    background_color: '',
    name_color: '',
    item_quality: 1,
    meta: '',
    tags: 'type:craft_part;devItem:yes;hideDesc:yes',
    icon_url: '!#ui/gameuiskin#item_type_craftpart.svg',
    icon_url_large: '!#ui/gameuiskin#item_type_craftpart.svg',
    bundle: '',
    name: `Item #${itemdefid}`,
    name_english: `Item #${itemdefid}`,
    description: '',
    description_english: '',
  };
}
