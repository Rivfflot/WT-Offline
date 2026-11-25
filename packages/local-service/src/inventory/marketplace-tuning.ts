/** Typed content of tuning/marketplace.jsonc. */
import { TuningError, type TuningReader } from '../tuning/tuning-reader.ts';

export type CosmeticCouponKind = 'skin' | 'decal' | 'attachable' | 'unlock';

export interface CouponPrice {
  readonly gjnCents: number;
  readonly quality: number;
}

interface RankTier<T> {
  readonly upToRank: number;
  readonly value: T;
}

export interface MarketplaceTuning {
  readonly maxPerPurchase: number;
  readonly vehiclePriceByVehicle: ReadonlyMap<string, number>;
  readonly vehiclePriceByRank: readonly RankTier<number>[];
  readonly vehicleQualityByRank: readonly RankTier<number>[];
  readonly cosmeticCoupons: Readonly<Record<CosmeticCouponKind, CouponPrice>>;
}

const COSMETIC_KINDS: readonly CosmeticCouponKind[] = ['skin', 'decal', 'attachable', 'unlock'];

export function readMarketplaceTuning(file: TuningReader): MarketplaceTuning {
  const vehicles = file.object('vehicleCoupons');
  const prices = vehicles.object('byVehicle');
  const cosmetic = file.object('cosmeticCoupons');
  return {
    maxPerPurchase: file.int('maxPerPurchase', { min: 1 }),
    vehiclePriceByVehicle: new Map(prices.keys().map((name) => [name, prices.money(name, { min: 0.01 })])),
    vehiclePriceByRank: rankTiers(vehicles, 'byRank', (entry) => entry.money('gjn', { min: 0.01 })),
    vehicleQualityByRank: rankTiers(vehicles, 'qualityByRank', (entry) => entry.int('quality', { min: 1, max: 5 })),
    cosmeticCoupons: Object.fromEntries(COSMETIC_KINDS.map((kind) => {
      const entry = cosmetic.object(kind);
      return [kind, { gjnCents: entry.money('gjn', { min: 0.01 }), quality: entry.int('quality', { min: 1, max: 5 }) }];
    })) as Record<CosmeticCouponKind, CouponPrice>,
  };
}

/** A vehicle coupon's price in GJN hundredths and its quality. */
export function vehicleCouponPrice(tuning: MarketplaceTuning, vehicle: string, rank: number): CouponPrice {
  return {
    gjnCents: tuning.vehiclePriceByVehicle.get(vehicle) ?? forRank(tuning.vehiclePriceByRank, rank),
    quality: forRank(tuning.vehicleQualityByRank, rank),
  };
}

function rankTiers<T>(file: TuningReader, key: string, read: (entry: TuningReader) => T): RankTier<T>[] {
  const tiers = file.list(key, (entry) => ({ upToRank: entry.int('upToRank', { min: 1 }), value: read(entry) })).sort((a, b) => a.upToRank - b.upToRank);
  if (tiers.length === 0) throw new TuningError(`tuning file marketplace.jsonc: vehicleCoupons.${key} must have at least one tier`);
  return tiers;
}

/** The first tier whose upToRank covers the rank; the last tier above the highest. */
function forRank<T>(tiers: readonly RankTier<T>[], rank: number): T {
  return (tiers.find((tier) => rank <= tier.upToRank) ?? tiers[tiers.length - 1]!).value;
}
