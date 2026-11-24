/**
 * Local store catalogue: Golden Eagles packs, Silver Lions packs,
 * Premium Account durations (both Golden Eagles and GJN), and one vehicle pack per gift
 * vehicle in the tech tree.
 */
import { emptyBlock, setParam, type BlkBlock } from '@wto/blk';
import type { CatalogueVehicle } from '../game-data/datasets/vehicle-catalogue.ts';
import type { StoreBundleGuids } from '../game-data/datasets/store-bundles.ts';
import type { LocalizedText, UnitNamesMap } from '../game-data/datasets/unit-names.ts';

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
  readonly gjnCost?: number;
  /** Golden Eagles granted on purchase. */
  readonly goldIncome?: number;
  /** Silver Lions granted on purchase. */
  readonly silverIncome?: number;
  /** Premium Account days granted on purchase. */
  readonly premiumDays?: number;
  /** Gift vehicle granted on purchase, with any split-vehicle parts. */
  readonly vehicle?: CatalogueVehicle;
}

const EAGLES_PACKS: ReadonlyArray<{ readonly id: string; readonly gold: number; readonly gjn: number }> = [
  { id: 'eagles150', gold: 150, gjn: 1 },
  { id: 'eagles500', gold: 500, gjn: 3 },
  { id: 'eagles1000', gold: 1_000, gjn: 6 },
  { id: 'eagles2500', gold: 2_500, gjn: 14 },
  { id: 'eagles5000', gold: 5_000, gjn: 25 },
  { id: 'eagles10000', gold: 10_000, gjn: 50 },
  { id: 'eagles15000', gold: 15_000, gjn: 72 },
  { id: 'eagles20000', gold: 20_000, gjn: 95 },
  { id: 'eagles25000', gold: 25_000, gjn: 115 },
];

const SILVER_LIONS_PACKS: ReadonlyArray<{ readonly id: string; readonly silver: number; readonly goldCost: number }> = [
  { id: 'warpoints1k', silver: 1_000, goldCost: 3 },
  { id: 'warpoints10k', silver: 10_000, goldCost: 30 },
  { id: 'warpoints50k', silver: 50_000, goldCost: 120 },
  { id: 'warpoints120k', silver: 120_000, goldCost: 300 },
  { id: 'warpoints630k', silver: 630_000, goldCost: 1_500 },
  { id: 'warpoints1300k', silver: 1_300_000, goldCost: 3_000 },
];

const PREMIUM_GOLD_TIERS: ReadonlyArray<{ readonly id: string; readonly days: number; readonly goldCost: number }> = [
  { id: 'prem_1d', days: 1, goldCost: 190 },
  { id: 'prem_7d', days: 7, goldCost: 690 },
  { id: 'prem_15d', days: 15, goldCost: 1_190 },
  { id: 'prem_30d', days: 30, goldCost: 1_900 },
  { id: 'prem_90d', days: 90, goldCost: 4_900 },
  { id: 'prem_365d', days: 365, goldCost: 14_900 },
];

const PREMIUM_GJN_TIERS: ReadonlyArray<{ readonly id: string; readonly fallbackGuid: string; readonly days: number; readonly gjn: number }> = [
  { id: 'wto_prem_20d', fallbackGuid: 'A1E00020-5754-4F46-8F00-000000000020', days: 20, gjn: 8 },
  { id: 'wto_prem_60d', fallbackGuid: 'A1E00060-5754-4F46-8F00-000000000060', days: 60, gjn: 20 },
  { id: 'wto_prem_180d', fallbackGuid: 'A1E00180-5754-4F46-8F00-000000000180', days: 180, gjn: 40 },
];

interface PackTier {
  readonly gjn: number;
  readonly bonusGold: number;
  readonly bonusDays: number;
}

function packTierForRank(rank: number): PackTier {
  if (rank <= 2) return { gjn: 15, bonusGold: 1_000, bonusDays: 7 };
  if (rank === 3) return { gjn: 25, bonusGold: 1_000, bonusDays: 7 };
  if (rank === 4) return { gjn: 35, bonusGold: 1_000, bonusDays: 7 };
  if (rank === 5) return { gjn: 50, bonusGold: 2_000, bonusDays: 15 };
  if (rank === 6) return { gjn: 60, bonusGold: 2_000, bonusDays: 15 };
  if (rank === 7) return { gjn: 70, bonusGold: 2_500, bonusDays: 20 };
  return { gjn: 75, bonusGold: 3_000, bonusDays: 30 };
}

export class StoreCatalogue {
  readonly #byId = new Map<string, StoreProduct>();
  readonly #byGuid = new Map<string, StoreProduct>();
  readonly #priceBlk: BlkBlock;

  constructor(vehicles: readonly CatalogueVehicle[], bundleGuids: StoreBundleGuids, names: UnitNamesMap) {
    const products: StoreProduct[] = [];

    for (const pack of EAGLES_PACKS) {
      const guid = bundleGuids[pack.id];
      products.push({
        id: pack.id,
        kind: 'eagles',
        chapter: 'eagles',
        title: { en: `${pack.gold.toLocaleString('en-US')} Golden Eagles`, zh: `${pack.gold.toLocaleString('en-US')} 金鹰` },
        ...(guid ? { guid } : {}),
        gjnCost: pack.gjn,
        goldIncome: pack.gold,
      });
    }

    for (const pack of SILVER_LIONS_PACKS) {
      products.push({
        id: pack.id,
        kind: 'warpoints',
        chapter: 'warpoints',
        title: { en: `${pack.silver.toLocaleString('en-US')} Silver Lions`, zh: `${pack.silver.toLocaleString('en-US')} 银狮` },
        goldCost: pack.goldCost,
        silverIncome: pack.silver,
      });
    }

    for (const tier of PREMIUM_GOLD_TIERS) {
      products.push({
        id: tier.id,
        kind: 'premium-gold',
        chapter: 'premium',
        title: { en: `Premium Account (${tier.days}d)`, zh: `高级账户（${tier.days} 天）` },
        goldCost: tier.goldCost,
        premiumDays: tier.days,
      });
    }

    for (const tier of PREMIUM_GJN_TIERS) {
      const guid = bundleGuids[tier.id] ?? tier.fallbackGuid;
      products.push({
        id: tier.id,
        kind: 'premium-gjn',
        chapter: 'premium',
        title: { en: `Premium Account (${tier.days}d)`, zh: `高级账户（${tier.days} 天）` },
        guid,
        gjnCost: tier.gjn,
        premiumDays: tier.days,
      });
    }

    for (const vehicle of vehicles) {
      if (!isPackVehicle(vehicle)) continue;
      const tier = packTierForRank(vehicle.rank);
      const unitLabel = names[vehicle.name] ?? { en: vehicle.name, zh: vehicle.name };
      products.push({
        id: `wto_pack_${vehicle.name}`,
        kind: 'vehicle-pack',
        chapter: 'bonuses',
        title: { en: `${unitLabel.en} Pack`, zh: `${unitLabel.zh} 礼包` },
        gjnCost: tier.gjn,
        goldIncome: tier.bonusGold,
        premiumDays: tier.bonusDays,
        vehicle,
      });
    }

    for (const product of products) {
      this.#byId.set(product.id, product);
      if (product.guid) this.#byGuid.set(product.guid.toUpperCase(), product);
    }
    this.#priceBlk = buildEntitlementsPriceBlk(products);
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

  entitlementsPriceBlk(): BlkBlock {
    return this.#priceBlk;
  }
}

function isPackVehicle(vehicle: CatalogueVehicle): boolean {
  return vehicle.inTechTree
    && vehicle.gift
    && !vehicle.event
    && vehicle.marketplaceItemdefId === undefined
    && !vehicle.onlyShownWhenOwned;
}

function buildEntitlementsPriceBlk(products: readonly StoreProduct[]): BlkBlock {
  const root = emptyBlock();
  for (const product of products) {
    const block = emptyBlock(product.id);
    setParam(block, 'chapter', { type: 'string', value: product.chapter });

    if (product.kind === 'eagles') {
      setParam(block, 'onlinePurchase', { type: 'bool', value: true });
      setParam(block, 'group', { type: 'string', value: 'eagles100' });
      setParam(block, 'useGroupAmount', { type: 'bool', value: true });
      setParam(block, 'goldIncome', { type: 'int', value: product.goldIncome! });
    } else if (product.kind === 'warpoints') {
      setParam(block, 'group', { type: 'string', value: '1KWP' });
      setParam(block, 'useGroupAmount', { type: 'bool', value: true });
      setParam(block, 'wpIncome', { type: 'int', value: product.silverIncome! });
      setParam(block, 'goldCost', { type: 'int', value: product.goldCost! });
    } else if (product.kind === 'premium-gold') {
      setParam(block, 'alias', { type: 'string', value: 'PremiumAccount' });
      setParam(block, 'group', { type: 'string', value: 'PremiumAccount' });
      setParam(block, 'ttl', { type: 'int', value: product.premiumDays! });
      setParam(block, 'goldCost', { type: 'int', value: product.goldCost! });
    } else if (product.kind === 'premium-gjn') {
      setParam(block, 'onlinePurchase', { type: 'bool', value: true });
      setParam(block, 'alias', { type: 'string', value: 'PremiumAccount' });
      setParam(block, 'group', { type: 'string', value: 'PremiumAccount' });
      setParam(block, 'ttl', { type: 'int', value: product.premiumDays! });
    } else if (product.kind === 'vehicle-pack' && product.vehicle) {
      setParam(block, 'onlinePurchase', { type: 'bool', value: true });
      setParam(block, 'aircraftGift', { type: 'string', value: product.vehicle.name });
      if (product.goldIncome) setParam(block, 'goldIncome', { type: 'int', value: product.goldIncome });
    }

    root.blocks.push(block);
  }
  return root;
}
