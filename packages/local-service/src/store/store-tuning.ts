/** Typed content of tuning/store.jsonc. */
import { TuningError, type TuningReader } from '../tuning/tuning-reader.ts';

export interface GoldenEaglePack {
  readonly id: string;
  readonly goldenEagles: number;
  readonly gjnCents: number;
}

export interface SilverLionPack {
  readonly id: string;
  readonly silverLions: number;
  readonly goldenEagles: number;
}

export interface PremiumTier {
  readonly id: string;
  readonly days: number;
  /** Price: golden eagles for premiumForGoldenEagles, GJN hundredths for premiumForGjn. */
  readonly price: number;
}

export interface VehiclePackContent {
  readonly gjnCents: number;
  readonly goldenEagles: number;
  readonly premiumDays: number;
}

export interface StoreTuning {
  readonly goldenEaglePacks: readonly GoldenEaglePack[];
  readonly silverLionPacks: readonly SilverLionPack[];
  readonly premiumForGoldenEagles: readonly PremiumTier[];
  readonly premiumForGjn: readonly PremiumTier[];
  /** Sorted by upToRank. */
  readonly vehiclePacksByRank: readonly (VehiclePackContent & { readonly upToRank: number })[];
  /** Per-vehicle content; a field left out comes from the vehicle's rank tier. */
  readonly vehiclePacksByVehicle: ReadonlyMap<string, Partial<VehiclePackContent>>;
}

export function readStoreTuning(file: TuningReader): StoreTuning {
  const packs = file.object('vehiclePacks');
  const byRank = packs.list('byRank', (entry) => ({ upToRank: entry.int('upToRank', { min: 1 }), ...packContent(entry) }))
    .sort((a, b) => a.upToRank - b.upToRank);
  if (byRank.length === 0) throw new TuningError('tuning file store.jsonc: vehiclePacks.byRank must have at least one tier');
  return {
    goldenEaglePacks: file.list('goldenEaglePacks', (entry) => ({ id: entry.string('id'), goldenEagles: entry.int('goldenEagles', { min: 1 }), gjnCents: entry.money('gjn', { min: 0.01 }) })),
    silverLionPacks: file.list('silverLionPacks', (entry) => ({ id: entry.string('id'), silverLions: entry.int('silverLions', { min: 1 }), goldenEagles: entry.int('goldenEagles', { min: 1 }) })),
    premiumForGoldenEagles: file.list('premiumForGoldenEagles', (entry) => premiumTier(entry, 'goldenEagles')),
    premiumForGjn: file.list('premiumForGjn', (entry) => premiumTier(entry, 'gjn')),
    vehiclePacksByRank: byRank,
    vehiclePacksByVehicle: packs.table('byVehicle', partialPackContent),
  };
}

/** The pack content for a vehicle: its own entry over the first rank tier that covers its rank (the last tier above the highest). */
export function vehiclePackContent(tuning: StoreTuning, vehicle: string, rank: number): VehiclePackContent {
  const tier = tuning.vehiclePacksByRank.find((entry) => rank <= entry.upToRank) ?? tuning.vehiclePacksByRank[tuning.vehiclePacksByRank.length - 1]!;
  const own = tuning.vehiclePacksByVehicle.get(vehicle) ?? {};
  return {
    gjnCents: own.gjnCents ?? tier.gjnCents,
    goldenEagles: own.goldenEagles ?? tier.goldenEagles,
    premiumDays: own.premiumDays ?? tier.premiumDays,
  };
}

function premiumTier(entry: TuningReader, currency: 'goldenEagles' | 'gjn'): PremiumTier {
  const price = currency === 'gjn' ? entry.money('gjn', { min: 0.01 }) : entry.int('goldenEagles', { min: 1 });
  return { id: entry.string('id'), days: entry.int('days', { min: 1 }), price };
}

function packContent(entry: TuningReader): VehiclePackContent {
  return { gjnCents: entry.money('gjn', { min: 0.01 }), goldenEagles: entry.int('goldenEagles', { min: 0 }), premiumDays: entry.int('premiumDays', { min: 0 }) };
}

function partialPackContent(entry: TuningReader): Partial<VehiclePackContent> {
  return {
    ...(entry.has('gjn') ? { gjnCents: entry.money('gjn', { min: 0.01 }) } : {}),
    ...(entry.has('goldenEagles') ? { goldenEagles: entry.int('goldenEagles', { min: 0 }) } : {}),
    ...(entry.has('premiumDays') ? { premiumDays: entry.int('premiumDays', { min: 0 }) } : {}),
  };
}
