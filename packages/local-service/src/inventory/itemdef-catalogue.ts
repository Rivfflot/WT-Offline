/**
 * Generated external inventory item definitions (`GetItemDefsClient`), item shop prices
 * (`GetItemPrices`), generator drop tables (`GetItemDefChances` & `ExchangeItems`), and
 * GJN marketplace listings.
 */
import type { ExternalItemSources, MarketplaceDecorCoupon, MarketplaceUnlockCoupon } from '../game-data/datasets/external-item-sources.ts';
import type { ItemDefinition } from '../game-data/datasets/item-catalogue.ts';
import type { LocalizedText } from '../game-data/datasets/unit-names.ts';
import type { CatalogueVehicle } from '../game-data/datasets/vehicle-catalogue.ts';
import { vehicleTypeOfClass } from '../research/vehicle-types.ts';
import type { CouponAction, GeneratorDrop, ItemDefRecord, MarketplaceListing } from './itemdef-types.ts';

const DEFAULT_TIMESTAMP = '2026-01-01T00:00:00Z';

const RECYCLE_PART_IDS = [299000, 299001, 299002, 299003, 299004] as const;
const RECYCLE_SINGLE_OFFSET = 20;
const RECYCLE_GENERIC_GENERATOR_ID = 299030;

export const TACTICAL_CHEST_ID = 910001;
export const COLLECTOR_CHEST_ID = 910002;
const TACTICAL_CHEST_GEN_ID = 910101;
const COLLECTOR_CHEST_GEN_ID = 910102;

interface LocalizedItemDef {
  readonly base: Omit<ItemDefRecord, 'name' | 'description'>;
  readonly name: LocalizedText;
  readonly description: LocalizedText;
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

const MARKET_VEHICLE_GJN_BY_RANK: Readonly<Record<number, number>> = {
  1: 8,
  2: 14,
  3: 22,
  4: 35,
  5: 48,
  6: 59,
  7: 69,
  8: 75,
};

const QUALITY_COLORS: Readonly<Record<number, string>> = {
  1: '',
  2: '45aacc',
  3: '5599ff',
  4: 'aa66ff',
  5: 'dd8833',
};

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
  ) {
    const vehicleCouponIds: number[] = [];
    const decorCouponIds: number[] = [];

    // 1. 233 Marketplace vehicle coupons
    for (const vehicle of vehicles) {
      if (!vehicle.marketplaceItemdefId) continue;
      const id = vehicle.marketplaceItemdefId;
      const unitTitle = unitNames[vehicle.name] ?? { en: vehicle.name, zh: vehicle.name };
      const quality = vehicle.rank >= 6 ? 4 : vehicle.rank >= 4 ? 3 : 2;
      const color = QUALITY_COLORS[quality] ?? '45aacc';
      const gjnCost = MARKET_VEHICLE_GJN_BY_RANK[vehicle.rank] ?? 45;
      const tagType = unitClassTag(vehicle.unitClass);
      const marketUnitClass = marketUnitClassOf(vehicle.unitClass);

      this.#addDef(id, {
        type: 'item',
        marketable: true,
        market_hash_name: vehicle.name,
        item_quality: quality,
        name_color: color,
        tags: `type:${tagType}`,
        meta: `unit:t="${vehicle.name}"`,
        icon_url: '!#ui/gameuiskin#item_type_blueprints.svg',
        icon_url_large: '!#ui/gameuiskin#item_type_blueprints.svg',
      }, unitTitle, {
        en: `Exchangeable coupon for ${unitTitle.en} (Rank ${vehicle.rank}).`,
        zh: `可兑换载具券：${unitTitle.zh}（${vehicle.rank} 级）。`,
      });
      this.#coupons.set(id, { kind: 'vehicle', unitName: vehicle.name, parts: vehicle.parts });
      vehicleCouponIds.push(id);
      this.#addMarketListing({
        itemdefId: id,
        marketHashName: vehicle.name,
        category: 'vehicle',
        gjnCost,
        quality,
        nameColor: color,
        title: unitTitle,
        subtitle: { en: `Rank ${vehicle.rank} ${tagType}`, zh: `${vehicle.rank} 级载具兑换券` },
        country: vehicle.country,
        unitClass: marketUnitClass,
        rank: vehicle.rank,
        targetKey: vehicle.name,
      });
    }

    // 2. Decorator coupons (skins, decals, attachables)
    for (const decor of sources.decorCoupons) {
      this.#registerDecorCoupon(decor);
      decorCouponIds.push(decor.itemdefId);
    }

    // 3. Unlock / pilot-icon coupons
    for (const unlock of sources.unlockCoupons) {
      this.#registerUnlockCoupon(unlock);
      decorCouponIds.push(unlock.itemdefId);
    }

    // 4. Classic item wrappers (autoConsume internal_item) + recycle craft parts & generators
    const classicWrapperIds = this.#registerClassicWrappers(classicItems);
    this.#registerRecycleSystem(classicWrapperIds);

    // 5. External Silver-Lion supply chests & open generators
    this.#registerSupplyChests(classicWrapperIds, decorCouponIds, vehicleCouponIds);

    // 6. Workshop config referenced IDs (hidden stubs so login itemdef requests succeed cleanly)
    for (const workshopId of sources.workshopItemdefIds) {
      if (this.#defs.has(workshopId)) continue;
      this.#addDef(workshopId, {
        type: 'item',
        marketable: false,
        item_quality: 1,
        tags: 'type:craft_part;devItem:yes;hideDesc:yes',
        icon_url: '!#ui/gameuiskin#item_type_craftpart.svg',
        icon_url_large: '!#ui/gameuiskin#item_type_craftpart.svg',
      }, { en: `Workshop Component #${workshopId}`, zh: `工坊组件 #${workshopId}` }, { en: '', zh: '' });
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

  #registerDecorCoupon(decor: MarketplaceDecorCoupon): void {
    const quality = decor.kind === 'attachable' ? 3 : 2;
    const color = QUALITY_COLORS[quality] ?? '45aacc';
    const iconByKind = {
      skin: '!#ui/gameuiskin#item_type_skin.svg',
      decal: '!#ui/gameuiskin#item_type_decal.svg',
      attachable: '!#ui/gameuiskin#item_type_attachable.svg',
    } as const;
    const gjnByKind = { skin: 5, decal: 3, attachable: 8 } as const;
    const labelZh = { skin: '涂装兑换券', decal: '贴花兑换券', attachable: '3D 装饰挂件兑换券' } as const;
    const hashName = `${decor.kind}_${decor.itemdefId}`;

    this.#addDef(decor.itemdefId, {
      type: 'item',
      marketable: true,
      market_hash_name: hashName,
      item_quality: quality,
      name_color: color,
      tags: `type:${decor.kind}`,
      meta: `resource:t="${decor.resourceKey}"\nresourceType:t="${decor.kind}"`,
      icon_url: iconByKind[decor.kind],
      icon_url_large: iconByKind[decor.kind],
    }, decor.name, {
      en: `Coupon for ${decor.kind}: ${decor.name.en}.`,
      zh: `${labelZh[decor.kind]}：${decor.name.zh}。`,
    });
    this.#coupons.set(decor.itemdefId, { kind: 'decor', decorKind: decor.kind, resourceKey: decor.resourceKey });
    this.#addMarketListing({
      itemdefId: decor.itemdefId,
      marketHashName: hashName,
      category: decor.kind,
      gjnCost: gjnByKind[decor.kind],
      quality,
      nameColor: color,
      title: decor.name,
      subtitle: { en: `${decor.kind} coupon`, zh: labelZh[decor.kind] },
      targetKey: decor.resourceKey,
    });
  }

  #registerUnlockCoupon(unlock: MarketplaceUnlockCoupon): void {
    const quality = 3;
    const color = QUALITY_COLORS[quality] ?? '5599ff';
    const hashName = `unlock_${unlock.itemdefId}`;
    this.#addDef(unlock.itemdefId, {
      type: 'item',
      marketable: true,
      market_hash_name: hashName,
      item_quality: quality,
      name_color: color,
      tags: 'type:unlock',
      meta: `unlock:t="${unlock.unlockId}"`,
      icon_url: '!#ui/gameuiskin#item_type_unlock.svg',
      icon_url_large: '!#ui/gameuiskin#item_type_unlock.svg',
    }, unlock.name, {
      en: `Coupon for unlock: ${unlock.name.en}.`,
      zh: `头像/收藏解锁兑换券：${unlock.name.zh}。`,
    });
    this.#coupons.set(unlock.itemdefId, { kind: 'unlock', unlockId: unlock.unlockId });
    this.#addMarketListing({
      itemdefId: unlock.itemdefId,
      marketHashName: hashName,
      category: 'unlock',
      gjnCost: 6,
      quality,
      nameColor: color,
      title: unlock.name,
      subtitle: { en: 'Profile icon / unlock coupon', zh: '头像与解锁兑换券' },
      targetKey: unlock.unlockId,
    });
  }

  #registerClassicWrappers(classicItems: readonly ItemDefinition[]): ReadonlyMap<number, readonly number[]> {
    // Group non-expired classic items by their recycleItemResult (299000..299004) so recycling
    // and chest drops yield authentic boosters, universal spares, orders, and wagers.
    const byRecyclePart = new Map<number, number[]>();
    for (const partId of RECYCLE_PART_IDS) byRecyclePart.set(partId, []);

    const preferredByPart = new Map<number, ItemDefinition[]>();
    for (const item of classicItems) {
      if (item.expiresAt !== undefined) continue;
      if (item.type === 'personalDiscounts') continue;
      const partId = item.recycleItemResult ?? 299001;
      let bucket = preferredByPart.get(partId);
      if (!bucket) preferredByPart.set(partId, bucket = []);
      if (bucket.length < 8) bucket.push(item);
    }

    let nextWrapperId = 810001;
    for (const [partId, defs] of preferredByPart) {
      const targetList = byRecyclePart.get(partId) ?? [];
      for (const def of defs) {
        const wrapperId = nextWrapperId++;
        const count = def.name === 'item_universal_spare' ? 3 : 1;
        this.#addDef(wrapperId, {
          type: 'item',
          marketable: false,
          item_quality: 1,
          tags: 'type:internal_item;autoConsume:yes;showAsContentItem:yes;hideMarketablePropDesc:yes',
          meta: `item:t="${def.name}"\ncount:i=${count}`,
          icon_url: '!#ui/gameuiskin#item_type_trophies.svg',
          icon_url_large: '!#ui/gameuiskin#item_type_trophies.svg',
        }, { en: def.name, zh: def.name }, { en: '', zh: '' });
        this.#coupons.set(wrapperId, { kind: 'classic-item', itemName: def.name, count });
        targetList.push(wrapperId);
      }
      byRecyclePart.set(partId, targetList);
    }

    // Part 299002 corresponds to personalDiscounts: route its single-part generator to boosters + spares.
    const fallbackPool = [
      ...(byRecyclePart.get(299000) ?? []),
      ...(byRecyclePart.get(299001) ?? []),
    ];
    for (const partId of RECYCLE_PART_IDS) {
      if ((byRecyclePart.get(partId)?.length ?? 0) === 0) {
        byRecyclePart.set(partId, fallbackPool);
      }
    }
    return byRecyclePart;
  }

  #registerRecycleSystem(wrappersByPart: ReadonlyMap<number, readonly number[]>): void {
    const partNames: Readonly<Record<number, LocalizedText>> = {
      299000: { en: 'Spare Supply Fragment', zh: '备用载具回收组件' },
      299001: { en: 'Booster Fragment', zh: '加成卡回收组件' },
      299002: { en: 'Coupon Fragment', zh: '折扣券回收组件' },
      299003: { en: 'Order Fragment', zh: '任务令回收组件' },
      299004: { en: 'Wager Fragment', zh: '合同回收组件' },
    };

    const allWrappers = [...new Set([...wrappersByPart.values()].flat())];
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

    for (const partId of RECYCLE_PART_IDS) {
      const singleGenId = partId + RECYCLE_SINGLE_OFFSET;
      const title = partNames[partId] ?? { en: `Recycled Part #${partId}`, zh: `回收组件 #${partId}` };
      this.#addDef(partId, {
        type: 'item',
        marketable: false,
        item_quality: 1,
        used_to_create: `${singleGenId}x1;${RECYCLE_GENERIC_GENERATOR_ID}x1`,
        tags: 'type:craft_part;hideMarketablePropDesc:yes',
        icon_url: '!#ui/gameuiskin#item_type_craftpart.svg',
        icon_url_large: '!#ui/gameuiskin#item_type_craftpart.svg',
      }, title, {
        en: 'Obtained by recycling classic items; 2 fragments craft a new random tactical item.',
        zh: '回收经典道具所得；每 2 个组件可重新合成 1 件随机道具。',
      });

      const pool = wrappersByPart.get(partId) ?? allWrappers;
      const drops: GeneratorDrop[] = pool.map((id) => ({ itemdefId: id, weight: 10 }));
      this.#addDef(singleGenId, {
        type: 'generator',
        marketable: false,
        item_quality: 1,
        exchange: `${partId}x2`,
        bundle: pool.map((id) => `${id}x1`).join(';'),
        tags: 'devItem:yes',
        icon_url: '!#ui/gameuiskin#item_type_craftpart.svg',
        icon_url_large: '!#ui/gameuiskin#item_type_craftpart.svg',
      }, { en: 'Item Synthesizer', zh: '道具合成器' }, { en: '', zh: '' });
      this.#generators.set(singleGenId, {
        itemdefId: singleGenId,
        isChestGenerator: false,
        recipes: [{ components: [{ itemdefId: partId, quantity: 2 }] }],
        drops,
      });
    }

    const genericDrops: GeneratorDrop[] = allWrappers.map((id) => ({ itemdefId: id, weight: 10 }));
    this.#addDef(RECYCLE_GENERIC_GENERATOR_ID, {
      type: 'generator',
      marketable: false,
      item_quality: 1,
      exchange: pairStrings.join(';'),
      bundle: allWrappers.map((id) => `${id}x1`).join(';'),
      tags: 'devItem:yes',
      icon_url: '!#ui/gameuiskin#item_type_craftpart.svg',
      icon_url_large: '!#ui/gameuiskin#item_type_craftpart.svg',
    }, { en: 'Mixed Item Synthesizer', zh: '混搭道具合成器' }, { en: '', zh: '' });
    this.#generators.set(RECYCLE_GENERIC_GENERATOR_ID, {
      itemdefId: RECYCLE_GENERIC_GENERATOR_ID,
      isChestGenerator: false,
      recipes: pairRecipes,
      drops: genericDrops,
    });
  }

  #registerSupplyChests(
    wrappersByPart: ReadonlyMap<number, readonly number[]>,
    decorCouponIds: readonly number[],
    vehicleCouponIds: readonly number[],
  ): void {
    const commonWrappers = [
      ...(wrappersByPart.get(299000) ?? []).slice(0, 3),
      ...(wrappersByPart.get(299001) ?? []).slice(0, 5),
      ...(wrappersByPart.get(299003) ?? []).slice(0, 2),
    ];
    const sampleDecors = decorCouponIds.slice(0, 8);
    const sampleVehicles = vehicleCouponIds.slice(0, 6);
    const collectorVehicles = vehicleCouponIds.slice(6, 16);

    // Chest 1: Tactical Supply Chest (60,000 SL)
    const tacticalDrops: GeneratorDrop[] = [
      ...commonWrappers.map((id) => ({ itemdefId: id, weight: 80 })),
      ...sampleDecors.map((id) => ({ itemdefId: id, weight: 18 })),
      ...sampleVehicles.map((id) => ({ itemdefId: id, weight: 4 })),
    ];
    this.#registerChest(
      TACTICAL_CHEST_ID,
      TACTICAL_CHEST_GEN_ID,
      60000,
      2,
      '!#ui/images/chests/items_box2.avif',
      { en: 'Tactical Supply Chest', zh: '战术物资补给箱' },
      {
        en: 'Silver-Lion supply chest containing boosters, universal backups, decorator coupons, and rare vehicle coupons.',
        zh: '银狮物资补给箱：内含加成卡、通用备用载具、涂装/贴花/挂件券及稀有市场载具兑换券（点击可查看各项精确掉率）。',
      },
      tacticalDrops,
    );

    // Chest 2: Collector's Supply Chest (250,000 SL)
    const collectorDrops: GeneratorDrop[] = [
      ...commonWrappers.slice(0, 5).map((id) => ({ itemdefId: id, weight: 45 })),
      ...decorCouponIds.slice(8, 20).map((id) => ({ itemdefId: id, weight: 22 })),
      ...(collectorVehicles.length ? collectorVehicles : sampleVehicles).map((id) => ({ itemdefId: id, weight: 12 })),
    ];
    this.#registerChest(
      COLLECTOR_CHEST_ID,
      COLLECTOR_CHEST_GEN_ID,
      250000,
      4,
      '!#ui/images/chests/items_box3.avif',
      { en: "Collector's Supply Chest", zh: '典藏收藏家补给箱' },
      {
        en: 'High-tier Silver-Lion supply chest with elevated drop rates for marketplace vehicle and decorator coupons.',
        zh: '高阶银狮补给箱：大幅提升稀有市场载具兑换券与 3D 装饰挂件/涂装券的掉落概率。',
      },
      collectorDrops,
    );
  }

  #registerChest(
    chestId: number,
    genId: number,
    silverLions: number,
    quality: number,
    icon: string,
    title: LocalizedText,
    desc: LocalizedText,
    drops: readonly GeneratorDrop[],
  ): void {
    const color = QUALITY_COLORS[quality] ?? '45aacc';
    this.#addDef(chestId, {
      type: 'item',
      marketable: false,
      item_quality: quality,
      name_color: color,
      used_to_create: `${genId}x1`,
      tags: 'type:chest;showChances:yes;allowToBuyAmount:10;isAllowSkipOpeningAnim:yes;hideMarketablePropDesc:yes',
      icon_url: icon,
      icon_url_large: icon,
    }, title, desc);
    this.#prices.set(chestId, { itemdefId: chestId, silverLions, goldenEagles: 0 });

    const bundleStr = drops.map((d) => `${d.itemdefId}x1`).join(';');
    this.#addDef(genId, {
      type: 'generator',
      marketable: false,
      item_quality: quality,
      name_color: color,
      exchange: `${chestId}x1`,
      bundle: bundleStr,
      tags: 'devItem:yes',
      icon_url: icon,
      icon_url_large: icon,
    }, title, { en: '', zh: '' });
    this.#generators.set(genId, {
      itemdefId: genId,
      isChestGenerator: true,
      chestItemdefId: chestId,
      recipes: [{ components: [{ itemdefId: chestId, quantity: 1 }] }],
      drops,
    });
  }

  #addDef(
    itemdefid: number,
    partial: Partial<Omit<ItemDefRecord, 'itemdefid' | 'name' | 'name_english' | 'description' | 'description_english'>> & {
      readonly type: ItemDefRecord['type'];
      readonly tags: string;
      readonly icon_url: string;
    },
    name: LocalizedText,
    description: LocalizedText,
  ): void {
    this.#defs.set(itemdefid, {
      base: {
        itemdefid,
        type: partial.type,
        Timestamp: partial.Timestamp ?? DEFAULT_TIMESTAMP,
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
    });
  }

  #addMarketListing(listing: MarketplaceListing): void {
    this.#marketListings.push(listing);
    this.#marketById.set(listing.itemdefId, listing);
  }
}

function unitClassTag(unitClass: string): string {
  switch (vehicleTypeOfClass(unitClass)) {
    case 'Aircraft':
      return 'aircraft';
    case 'Helicopter':
      return 'helicopter';
    case 'Tank':
      return 'tank';
    case 'Ship':
    case 'Boat':
      return 'ship';
    default:
      return 'tank';
  }
}

function marketUnitClassOf(unitClass: string): string {
  switch (vehicleTypeOfClass(unitClass)) {
    case 'Aircraft':
      return 'aircraft';
    case 'Helicopter':
      return 'helicopter';
    case 'Tank':
      return 'tank';
    case 'Ship':
      return 'ship';
    case 'Boat':
      return 'boat';
    default:
      return 'tank';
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
    Timestamp: DEFAULT_TIMESTAMP,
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
