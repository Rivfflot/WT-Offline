/**
 * Local store catalogue: Golden Eagles packs, Silver Lions
 * packs, Premium Account durations (both Golden Eagles and GJN), multi-vehicle bundles/starter
 * packs, and one vehicle pack per remaining gift vehicle in the tech tree. What is sold and for
 * how much is tuning (tuning/store.jsonc); which vehicles get a single-vehicle pack follows the
 * game data (isPackVehicle).
 *
 * Pure domain catalogue: protocol-layer DataBlock serialization for `cln_get_entitlements_price_ex`
 * lives in `char/actions/store-actions.ts`.
 */
import { singleVehiclePackId, stableGuid } from '@wto/blk';
import type { StoreBundleGuids } from '../game-data/datasets/store-bundles.ts';
import type { UiLabels } from '../game-data/datasets/ui-labels.ts';
import type { LocalizedText, UnitNamesMap } from '../game-data/datasets/unit-names.ts';
import type { CatalogueVehicle } from '../game-data/datasets/vehicle-catalogue.ts';
import { TuningError } from '../tuning/tuning-reader.ts';
import { vehiclePackContent, type MultiPackNaming, type StoreTuning } from './store-tuning.ts';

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
  /** Vehicles granted on purchase (1 for single packs, 2-3 for starter/bundle packs), with any split-vehicle parts. */
  readonly vehicles?: readonly CatalogueVehicle[];
  /** Stock group artwork resource name for a multi-vehicle pack. */
  readonly artworkGroup?: string;
  /** Localized names of `vehicles` in the same order. */
  readonly vehicleTitles?: readonly LocalizedText[];
}

export class StoreCatalogue {
  readonly #byId = new Map<string, StoreProduct>();
  readonly #byGuid = new Map<string, StoreProduct>();

  constructor(
    vehicles: readonly CatalogueVehicle[],
    bundleGuids: StoreBundleGuids,
    names: UnitNamesMap,
    labels: UiLabels,
    tuning: StoreTuning,
  ) {
    const products: StoreProduct[] = [
      ...buildEaglesProducts(tuning, bundleGuids),
      ...buildSilverProducts(tuning),
      ...buildPremiumGoldProducts(tuning),
      ...buildPremiumGjnProducts(tuning, bundleGuids),
      ...buildVehiclePackProducts(tuning, vehicles, names, labels),
    ];

    for (const product of products) {
      if (this.#byId.has(product.id)) throw new TuningError(`store catalogue: duplicate product id "${product.id}"`);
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

function buildVehiclePackProducts(
  tuning: StoreTuning,
  vehicles: readonly CatalogueVehicle[],
  names: UnitNamesMap,
  labels: UiLabels,
): StoreProduct[] {
  const byName = new Map(vehicles.map((vehicle) => [vehicle.name, vehicle]));
  const inMultiPack = new Set<string>();
  const multiPacks: StoreProduct[] = tuning.multiVehiclePacks.map((pack) => {
    const packVehicles = pack.vehicles.map((unitName) => {
      const found = byName.get(unitName);
      if (!found) throw new TuningError(`tuning file store.jsonc: multiVehiclePacks (${pack.id}) references unknown vehicle "${unitName}"`);
      inMultiPack.add(unitName);
      return found;
    });
    return {
      id: pack.id,
      guid: stableGuid(pack.id),
      kind: 'vehicle-pack',
      chapter: 'bonuses',
      title: resolveMultiPackTitle(pack.id, pack.naming, packVehicles[0]!, names, labels),
      ...(pack.naming.kind === 'group' ? { artworkGroup: pack.naming.groupKey.slice('shop/group/'.length) } : {}),
      gjnCostCents: pack.gjnCents,
      ...(pack.goldenEagles ? { goldIncome: pack.goldenEagles } : {}),
      ...(pack.silverLions ? { silverIncome: pack.silverLions } : {}),
      ...(pack.premiumDays ? { premiumDays: pack.premiumDays } : {}),
      vehicles: packVehicles,
      vehicleTitles: packVehicles.map((vehicle) => names[vehicle.name] ?? { en: vehicle.name, zh: vehicle.name }),
    };
  });

  const singlePacks: StoreProduct[] = vehicles
    .filter((vehicle) => isPackVehicle(vehicle) && !inMultiPack.has(vehicle.name))
    .map((vehicle) => {
      const content = vehiclePackContent(tuning, vehicle.name, vehicle.rank);
      const unitLabel = names[vehicle.name] ?? { en: vehicle.name, zh: vehicle.name };
      const id = singleVehiclePackId(vehicle.name);
      return {
        id,
        guid: stableGuid(id),
        kind: 'vehicle-pack',
        chapter: 'bonuses',
        title: { en: `${unitLabel.en} Pack`, zh: `${unitLabel.zh} 礼包` },
        gjnCostCents: content.gjnCents,
        ...(content.goldenEagles ? { goldIncome: content.goldenEagles } : {}),
        ...(content.silverLions ? { silverIncome: content.silverLions } : {}),
        ...(content.premiumDays ? { premiumDays: content.premiumDays } : {}),
        vehicles: [vehicle],
        vehicleTitles: [unitLabel],
      };
    });

  return [...multiPacks, ...singlePacks];
}

function resolveMultiPackTitle(
  packId: string,
  naming: MultiPackNaming,
  firstVehicle: CatalogueVehicle,
  names: UnitNamesMap,
  labels: UiLabels,
): LocalizedText {
  if (naming.kind === 'custom') return naming.title;
  if (naming.kind === 'group') {
    const group = names[naming.groupKey];
    if (!group) throw new Error(`lang/units.csv has no "${naming.groupKey}" entry for multi-vehicle pack "${packId}"`);
    return { en: `${group.en} Pack`, zh: `${group.zh}礼包` };
  }
  const country = labels[firstVehicle.country];
  if (!country) throw new Error(`lang/menu.csv has no "${firstVehicle.country}" entry for starter pack "${packId}"`);
  return { en: `${country.en} Starter Pack`, zh: `${country.zh}新手礼包` };
}

function isPackVehicle(vehicle: CatalogueVehicle): boolean {
  return vehicle.inTechTree
    && vehicle.gift
    && !vehicle.event
    && vehicle.marketplaceItemdefId === undefined
    && !vehicle.onlyShownWhenOwned;
}
