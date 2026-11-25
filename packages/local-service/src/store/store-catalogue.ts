/**
 * Local store catalogue: Golden Eagles packs, Silver Lions
 * packs, Premium Account durations (both Golden Eagles and GJN), and one vehicle pack per
 * gift vehicle in the tech tree. What is sold and for how much is tuning (tuning/store.jsonc);
 * which vehicles get a pack follows the game data (isPackVehicle).
 *
 * Pure domain catalogue: protocol-layer DataBlock serialization for `cln_get_entitlements_price_ex`
 * lives in `char/actions/store-actions.ts`.
 */
import type { StoreBundleGuids } from '../game-data/datasets/store-bundles.ts';
import type { LocalizedText, UnitNamesMap } from '../game-data/datasets/unit-names.ts';
import type { CatalogueVehicle } from '../game-data/datasets/vehicle-catalogue.ts';
import { vehiclePackContent, type StoreTuning } from './store-tuning.ts';

export type StoreProductKind = 'eagles' | 'warpoints' | 'premium-gold' | 'premium-gjn' | 'vehicle-pack';

export interface StoreProduct {
  readonly id: string;
  readonly kind: StoreProductKind;
  readonly chapter: string;
  readonly title: LocalizedText;
  /** Store item GUID when offered via item_info.php / item_purchase.php. */
  readonly guid?: string;
  /** Price in Golden Eagles (in-game purchase via cln_buy_entitlement). */
  readonly goldCost?: number;
  /** Price in GJN (onlinePurchase via item_purchase.php or the local web store). */
  readonly gjnCostCents?: number;
  /** Golden Eagles granted on purchase. */
  readonly goldIncome?: number;
  /** Silver Lions granted on purchase. */
  readonly silverIncome?: number;
  /** Premium Account days granted on purchase. */
  readonly premiumDays?: number;
  /** Gift vehicle granted on purchase, with any split-vehicle parts. */
  readonly vehicle?: CatalogueVehicle;
}

export class StoreCatalogue {
  readonly #byId = new Map<string, StoreProduct>();
  readonly #byGuid = new Map<string, StoreProduct>();

  constructor(vehicles: readonly CatalogueVehicle[], bundleGuids: StoreBundleGuids, names: UnitNamesMap, tuning: StoreTuning) {
    const products: StoreProduct[] = [
      ...buildEaglesProducts(tuning, bundleGuids),
      ...buildSilverProducts(tuning),
      ...buildPremiumGoldProducts(tuning),
      ...buildPremiumGjnProducts(tuning, bundleGuids),
      ...buildVehiclePackProducts(tuning, vehicles, names),
    ];

    for (const product of products) {
      this.#byId.set(product.id, product);
      if (product.guid) this.#byGuid.set(product.guid.toUpperCase(), product);
    }
  }

  allProducts(): readonly StoreProduct[] {
    return [...this.#byId.values()];
  }

  byId(id: string): StoreProduct | undefined {
    return this.#byId.get(id);
  }

  byGuid(guid: string): StoreProduct | undefined {
    return this.#byGuid.get(guid.trim().toUpperCase());
  }
}

function buildEaglesProducts(tuning: StoreTuning, bundleGuids: StoreBundleGuids): StoreProduct[] {
  return tuning.goldenEaglePacks.map((pack) => {
    const guid = bundleGuids[pack.id];
    return {
      id: pack.id,
      kind: 'eagles',
      chapter: 'eagles',
      title: { en: `${pack.goldenEagles.toLocaleString('en-US')} Golden Eagles`, zh: `${pack.goldenEagles.toLocaleString('en-US')} 金鹰` },
      ...(guid ? { guid } : {}),
      gjnCostCents: pack.gjnCents,
      goldIncome: pack.goldenEagles,
    };
  });
}

function buildSilverProducts(tuning: StoreTuning): StoreProduct[] {
  return tuning.silverLionPacks.map((pack) => ({
    id: pack.id,
    kind: 'warpoints',
    chapter: 'warpoints',
    title: { en: `${pack.silverLions.toLocaleString('en-US')} Silver Lions`, zh: `${pack.silverLions.toLocaleString('en-US')} 银狮` },
    goldCost: pack.goldenEagles,
    silverIncome: pack.silverLions,
  }));
}

function buildPremiumGoldProducts(tuning: StoreTuning): StoreProduct[] {
  return tuning.premiumForGoldenEagles.map((tier) => ({
    id: tier.id,
    kind: 'premium-gold',
    chapter: 'premium',
    title: { en: `Premium Account (${tier.days}d)`, zh: `高级账户（${tier.days} 天）` },
    goldCost: tier.price,
    premiumDays: tier.days,
  }));
}

function buildPremiumGjnProducts(tuning: StoreTuning, bundleGuids: StoreBundleGuids): StoreProduct[] {
  return tuning.premiumForGjn.map((tier) => {
    const guid = bundleGuids[tier.id];
    return {
      id: tier.id,
      kind: 'premium-gjn',
      chapter: 'premium',
      title: { en: `Premium Account (${tier.days}d)`, zh: `高级账户（${tier.days} 天）` },
      ...(guid ? { guid } : {}),
      gjnCostCents: tier.price,
      premiumDays: tier.days,
    };
  });
}

function buildVehiclePackProducts(tuning: StoreTuning, vehicles: readonly CatalogueVehicle[], names: UnitNamesMap): StoreProduct[] {
  return vehicles.filter(isPackVehicle).map((vehicle) => {
    const content = vehiclePackContent(tuning, vehicle.name, vehicle.rank);
    const unitLabel = names[vehicle.name] ?? { en: vehicle.name, zh: vehicle.name };
    return {
      id: `wto_pack_${vehicle.name}`,
      kind: 'vehicle-pack',
      chapter: 'bonuses',
      title: { en: `${unitLabel.en} Pack`, zh: `${unitLabel.zh} 礼包` },
      gjnCostCents: content.gjnCents,
      ...(content.goldenEagles ? { goldIncome: content.goldenEagles } : {}),
      ...(content.premiumDays ? { premiumDays: content.premiumDays } : {}),
      vehicle,
    };
  });
}

function isPackVehicle(vehicle: CatalogueVehicle): boolean {
  return vehicle.inTechTree
    && vehicle.gift
    && !vehicle.event
    && vehicle.marketplaceItemdefId === undefined
    && !vehicle.onlyShownWhenOwned;
}
