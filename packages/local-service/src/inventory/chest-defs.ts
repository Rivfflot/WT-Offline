/**
 * External Silver-Lion supply chests (`910001`, `910002`) and their keyless open generators
 * (`910101`, `910102`), using deterministic rank-and-country prize selection.
 */
import type { LocalizedText } from '../game-data/datasets/unit-names.ts';
import type { CatalogueVehicle } from '../game-data/datasets/vehicle-catalogue.ts';
import {
  makeLocalizedItemDef,
  QUALITY_COLORS,
  type ExternalItemPrice,
  type GeneratorDefinition,
  type GeneratorDrop,
  type LocalizedItemDef,
} from './itemdef-types.ts';

export const TACTICAL_CHEST_ID = 910001;
export const COLLECTOR_CHEST_ID = 910002;
const TACTICAL_CHEST_GEN_ID = 910101;
const COLLECTOR_CHEST_GEN_ID = 910102;

export interface SupplyChestSources {
  readonly wrappersByPart: ReadonlyMap<number, readonly number[]>;
  readonly skinCouponIds: readonly number[];
  readonly decalCouponIds: readonly number[];
  readonly attachableCouponIds: readonly number[];
  /** Sorted deterministically by (rank, country, name). */
  readonly sortedMarketVehicles: readonly CatalogueVehicle[];
}

export interface SupplyChestBuildResult {
  readonly defs: readonly LocalizedItemDef[];
  readonly prices: readonly ExternalItemPrice[];
  readonly generators: readonly GeneratorDefinition[];
}

export function buildSupplyChests(sources: SupplyChestSources): SupplyChestBuildResult {
  const commonWrappers = [
    ...(sources.wrappersByPart.get(299000) ?? []).slice(0, 3),
    ...(sources.wrappersByPart.get(299001) ?? []).slice(0, 5),
    ...(sources.wrappersByPart.get(299003) ?? []).slice(0, 2),
  ];
  const midTierVehicles = pickAcrossCountries(sources.sortedMarketVehicles.filter((v) => v.rank <= 4), 6).map((v) => v.marketplaceItemdefId!);
  const highTierVehicles = pickAcrossCountries(sources.sortedMarketVehicles.filter((v) => v.rank >= 5), 10).map((v) => v.marketplaceItemdefId!);

  const tactical = buildTacticalChest(commonWrappers, sources, midTierVehicles);
  const collector = buildCollectorChest(commonWrappers, sources, highTierVehicles.length ? highTierVehicles : midTierVehicles);
  return {
    defs: [...tactical.defs, ...collector.defs],
    prices: [tactical.price, collector.price],
    generators: [tactical.generator, collector.generator],
  };
}

function buildTacticalChest(commonWrappers: readonly number[], sources: SupplyChestSources, vehicleIds: readonly number[]) {
  const decors = [...sources.skinCouponIds.slice(0, 3), ...sources.decalCouponIds.slice(0, 2), ...sources.attachableCouponIds.slice(0, 3)];
  return createChestPair({
    chestId: TACTICAL_CHEST_ID,
    genId: TACTICAL_CHEST_GEN_ID,
    silverLions: 60_000,
    quality: 2,
    icon: '!#ui/images/chests/items_box2.avif',
    title: { en: 'Tactical Supply Chest', zh: '战术物资补给箱' },
    desc: {
      en: 'Silver-Lion supply chest containing boosters, universal backups, decorator coupons, and Rank I-IV vehicle coupons.',
      zh: '银狮物资补给箱：内含加成卡、通用备用载具、涂装/贴花/挂件券及 I～IV 级市场载具兑换券（点击可查看各项精确掉率）。',
    },
    drops: [
      ...commonWrappers.map((itemdefId) => ({ itemdefId, weight: 80 })),
      ...decors.map((itemdefId) => ({ itemdefId, weight: 18 })),
      ...vehicleIds.map((itemdefId) => ({ itemdefId, weight: 4 })),
    ],
  });
}

function buildCollectorChest(commonWrappers: readonly number[], sources: SupplyChestSources, vehicleIds: readonly number[]) {
  const decors = [...sources.skinCouponIds.slice(3, 8), ...sources.decalCouponIds.slice(2, 4), ...sources.attachableCouponIds.slice(3, 8)];
  return createChestPair({
    chestId: COLLECTOR_CHEST_ID,
    genId: COLLECTOR_CHEST_GEN_ID,
    silverLions: 250_000,
    quality: 4,
    icon: '!#ui/images/chests/items_box3.avif',
    title: { en: "Collector's Supply Chest", zh: '典藏收藏家补给箱' },
    desc: {
      en: 'High-tier Silver-Lion supply chest with elevated drop rates for Rank V+ marketplace vehicle and decorator coupons.',
      zh: '高阶银狮补给箱：大幅提升 V 级以上稀有市场载具兑换券与 3D 装饰挂件/涂装券的掉落概率。',
    },
    drops: [
      ...commonWrappers.slice(0, 5).map((itemdefId) => ({ itemdefId, weight: 45 })),
      ...decors.map((itemdefId) => ({ itemdefId, weight: 22 })),
      ...vehicleIds.map((itemdefId) => ({ itemdefId, weight: 12 })),
    ],
  });
}

/**
 * Deterministically select `limit` vehicles from an already `(rank, country, name)`-sorted list,
 * rotating across distinct countries first so every major nation is represented before repeating.
 */
export function pickAcrossCountries(sorted: readonly CatalogueVehicle[], limit: number): CatalogueVehicle[] {
  const picked: CatalogueVehicle[] = [];
  const usedNames = new Set<string>();
  const seenCountriesInPass = new Set<string>();

  while (picked.length < limit && picked.length < sorted.length) {
    seenCountriesInPass.clear();
    let addedInPass = false;
    for (const vehicle of sorted) {
      if (usedNames.has(vehicle.name) || seenCountriesInPass.has(vehicle.country)) continue;
      seenCountriesInPass.add(vehicle.country);
      usedNames.add(vehicle.name);
      picked.push(vehicle);
      addedInPass = true;
      if (picked.length >= limit) break;
    }
    if (!addedInPass) break;
  }
  return picked;
}

function createChestPair(spec: {
  readonly chestId: number;
  readonly genId: number;
  readonly silverLions: number;
  readonly quality: number;
  readonly icon: string;
  readonly title: LocalizedText;
  readonly desc: LocalizedText;
  readonly drops: readonly GeneratorDrop[];
}): {
  readonly defs: readonly LocalizedItemDef[];
  readonly price: ExternalItemPrice;
  readonly generator: GeneratorDefinition;
} {
  const color = QUALITY_COLORS[spec.quality] ?? '45aacc';
  const chestDef = makeLocalizedItemDef(spec.chestId, {
    type: 'item',
    marketable: false,
    item_quality: spec.quality,
    name_color: color,
    used_to_create: `${spec.genId}x1`,
    tags: 'type:chest;showChances:yes;allowToBuyAmount:10;isAllowSkipOpeningAnim:yes;hideMarketablePropDesc:yes',
    icon_url: spec.icon,
  }, spec.title, spec.desc);

  const genDef = makeLocalizedItemDef(spec.genId, {
    type: 'generator',
    marketable: false,
    item_quality: spec.quality,
    name_color: color,
    exchange: `${spec.chestId}x1`,
    bundle: spec.drops.map((d) => `${d.itemdefId}x1`).join(';'),
    tags: 'devItem:yes',
    icon_url: spec.icon,
  }, spec.title, { en: '', zh: '' });

  return {
    defs: [chestDef, genDef],
    price: { itemdefId: spec.chestId, silverLions: spec.silverLions, goldenEagles: 0 },
    generator: {
      itemdefId: spec.genId,
      isChestGenerator: true,
      chestItemdefId: spec.chestId,
      recipes: [{ components: [{ itemdefId: spec.chestId, quantity: 1 }] }],
      drops: spec.drops,
    },
  };
}
