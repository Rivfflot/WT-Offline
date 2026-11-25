/**
 * Classic-item `autoConsume` wrappers (`810001+`), recycled craft fragments (`299000..299004`),
 * and re-synthesis generators (`299020..299024`, `299030`; implementation notes).
 */
import type { ItemDefinition } from '../game-data/datasets/item-catalogue.ts';
import type { LocalizedText } from '../game-data/datasets/unit-names.ts';
import {
  makeLocalizedItemDef,
  type CouponAction,
  type GeneratorDefinition,
  type GeneratorDrop,
  type GeneratorRecipe,
  type LocalizedItemDef,
} from './itemdef-types.ts';

export const RECYCLE_PART_IDS = [299000, 299001, 299002, 299003, 299004] as const;
const RECYCLE_SINGLE_OFFSET = 20;
const RECYCLE_GENERIC_GENERATOR_ID = 299030;

const PART_NAMES: Readonly<Record<number, LocalizedText>> = {
  299000: { en: 'Spare Supply Fragment', zh: '备用载具回收组件' },
  299001: { en: 'Booster Fragment', zh: '加成卡回收组件' },
  299002: { en: 'Coupon Fragment', zh: '折扣券回收组件' },
  299003: { en: 'Order Fragment', zh: '任务令回收组件' },
  299004: { en: 'Wager Fragment', zh: '合同回收组件' },
};

export interface RecyclingBuildResult {
  readonly defs: readonly LocalizedItemDef[];
  readonly coupons: ReadonlyArray<readonly [number, CouponAction]>;
  readonly generators: readonly GeneratorDefinition[];
  readonly wrappersByPart: ReadonlyMap<number, readonly number[]>;
}

export function buildRecyclingDefs(classicItems: readonly ItemDefinition[]): RecyclingBuildResult {
  const defs: LocalizedItemDef[] = [];
  const coupons: Array<readonly [number, CouponAction]> = [];
  const generators: GeneratorDefinition[] = [];

  const wrappersByPart = buildClassicWrappers(classicItems, defs, coupons);
  const allWrappers = [...new Set([...wrappersByPart.values()].flat())];
  for (const partId of RECYCLE_PART_IDS) {
    registerSinglePartSynthesizer(partId, wrappersByPart.get(partId) ?? allWrappers, defs, generators);
  }
  registerMixedSynthesizer(allWrappers, defs, generators);
  return { defs, coupons, generators, wrappersByPart };
}

function registerSinglePartSynthesizer(
  partId: number,
  pool: readonly number[],
  defs: LocalizedItemDef[],
  generators: GeneratorDefinition[],
): void {
  const singleGenId = partId + RECYCLE_SINGLE_OFFSET;
  const title = PART_NAMES[partId] ?? { en: `Recycled Part #${partId}`, zh: `回收组件 #${partId}` };
  defs.push(makeLocalizedItemDef(partId, {
    type: 'item',
    marketable: false,
    item_quality: 1,
    used_to_create: `${singleGenId}x1;${RECYCLE_GENERIC_GENERATOR_ID}x1`,
    tags: 'type:craft_part;hideMarketablePropDesc:yes',
    icon_url: '!#ui/gameuiskin#item_type_craftpart.svg',
  }, title, {
    en: 'Obtained by recycling classic items; 2 fragments craft a new random tactical item.',
    zh: '回收经典道具所得；每 2 个组件可重新合成 1 件随机道具。',
  }));
  defs.push(makeLocalizedItemDef(singleGenId, {
    type: 'generator',
    marketable: false,
    item_quality: 1,
    exchange: `${partId}x2`,
    bundle: pool.map((id) => `${id}x1`).join(';'),
    tags: 'devItem:yes',
    icon_url: '!#ui/gameuiskin#item_type_craftpart.svg',
  }, { en: 'Item Synthesizer', zh: '道具合成器' }, { en: '', zh: '' }));
  generators.push({
    itemdefId: singleGenId,
    isChestGenerator: false,
    recipes: [{ components: [{ itemdefId: partId, quantity: 2 }] }],
    drops: pool.map((id): GeneratorDrop => ({ itemdefId: id, weight: 10 })),
  });
}

function registerMixedSynthesizer(
  allWrappers: readonly number[],
  defs: LocalizedItemDef[],
  generators: GeneratorDefinition[],
): void {
  const { pairRecipes, pairStrings } = buildPairRecipes();
  defs.push(makeLocalizedItemDef(RECYCLE_GENERIC_GENERATOR_ID, {
    type: 'generator',
    marketable: false,
    item_quality: 1,
    exchange: pairStrings.join(';'),
    bundle: allWrappers.map((id) => `${id}x1`).join(';'),
    tags: 'devItem:yes',
    icon_url: '!#ui/gameuiskin#item_type_craftpart.svg',
  }, { en: 'Mixed Item Synthesizer', zh: '混搭道具合成器' }, { en: '', zh: '' }));
  generators.push({
    itemdefId: RECYCLE_GENERIC_GENERATOR_ID,
    isChestGenerator: false,
    recipes: pairRecipes,
    drops: allWrappers.map((id): GeneratorDrop => ({ itemdefId: id, weight: 10 })),
  });
}

function buildClassicWrappers(
  classicItems: readonly ItemDefinition[],
  defs: LocalizedItemDef[],
  coupons: Array<readonly [number, CouponAction]>,
): ReadonlyMap<number, readonly number[]> {
  const byRecyclePart = new Map<number, number[]>();
  for (const partId of RECYCLE_PART_IDS) byRecyclePart.set(partId, []);

  // Sort deterministically by item id so wrapper IDs and drop pools do not depend on BLK order.
  const sortedPermanent = classicItems
    .filter((item) => item.expiresAt === undefined && item.type !== 'personalDiscounts')
    .sort((a, b) => a.name.localeCompare(b.name));

  const preferredByPart = new Map<number, ItemDefinition[]>();
  for (const item of sortedPermanent) {
    const partId = item.recycleItemResult ?? 299001;
    let bucket = preferredByPart.get(partId);
    if (!bucket) preferredByPart.set(partId, bucket = []);
    if (bucket.length < 8) bucket.push(item);
  }

  let nextWrapperId = 810001;
  for (const partId of RECYCLE_PART_IDS) {
    const targetList = byRecyclePart.get(partId) ?? [];
    for (const def of preferredByPart.get(partId) ?? []) {
      const wrapperId = nextWrapperId++;
      const count = def.name === 'item_universal_spare' ? 3 : 1;
      defs.push(makeLocalizedItemDef(wrapperId, {
        type: 'item',
        marketable: false,
        item_quality: 1,
        tags: 'type:internal_item;autoConsume:yes;showAsContentItem:yes;hideMarketablePropDesc:yes',
        meta: `item:t="${def.name}"\ncount:i=${count}`,
        icon_url: '!#ui/gameuiskin#item_type_trophies.svg',
      }, { en: def.name, zh: def.name }, { en: '', zh: '' }));
      coupons.push([wrapperId, { kind: 'classic-item', itemName: def.name, count }]);
      targetList.push(wrapperId);
    }
    byRecyclePart.set(partId, targetList);
  }

  const fallbackPool = [...(byRecyclePart.get(299000) ?? []), ...(byRecyclePart.get(299001) ?? [])];
  for (const partId of RECYCLE_PART_IDS) {
    if ((byRecyclePart.get(partId)?.length ?? 0) === 0) byRecyclePart.set(partId, fallbackPool);
  }
  return byRecyclePart;
}

function buildPairRecipes(): { readonly pairRecipes: readonly GeneratorRecipe[]; readonly pairStrings: readonly string[] } {
  const pairRecipes: GeneratorRecipe[] = [];
  const pairStrings: string[] = [];
  for (let i = 0; i < RECYCLE_PART_IDS.length; i += 1) {
    for (let j = i + 1; j < RECYCLE_PART_IDS.length; j += 1) {
      const a = RECYCLE_PART_IDS[i]!;
      const b = RECYCLE_PART_IDS[j]!;
      pairRecipes.push({ components: [{ itemdefId: a, quantity: 1 }, { itemdefId: b, quantity: 1 }] });
      pairStrings.push(`${a}x1,${b}x1`);
    }
  }
  return { pairRecipes, pairStrings };
}
