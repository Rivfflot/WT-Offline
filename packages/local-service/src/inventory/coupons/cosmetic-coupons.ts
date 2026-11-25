/**
 * Decorator coupons (skins, decals, attachables), unlock/profile-icon coupons, and hidden
 * workshop stub itemdefs.
 */
import type {
  ExternalItemSources,
  MarketplaceDecorCoupon,
  MarketplaceUnlockCoupon,
} from '../../game-data/datasets/external-item-sources.ts';
import {
  makeLocalizedItemDef,
  QUALITY_COLORS,
  type CouponAction,
  type LocalizedItemDef,
  type MarketplaceListing,
} from '../itemdef-types.ts';
import { cosmeticCouponPrice, type MarketplaceTuning } from '../marketplace-tuning.ts';

const ICON_BY_KIND = {
  skin: '!#ui/gameuiskin#item_type_skin.svg',
  decal: '!#ui/gameuiskin#item_type_decal.svg',
  attachable: '!#ui/gameuiskin#item_type_attachable.svg',
} as const;

const LABEL_ZH_BY_KIND = {
  skin: '涂装兑换券',
  decal: '贴花兑换券',
  attachable: '3D 装饰挂件兑换券',
} as const;

export interface CosmeticCouponBuildResult {
  readonly defs: readonly LocalizedItemDef[];
  readonly coupons: ReadonlyArray<readonly [number, CouponAction]>;
  readonly listings: readonly MarketplaceListing[];
  /** Sorted ascending by itemdefId per category for deterministic chest selection. */
  readonly skinCouponIds: readonly number[];
  readonly decalCouponIds: readonly number[];
  readonly attachableCouponIds: readonly number[];
  readonly workshopStubs: readonly LocalizedItemDef[];
}

export function buildCosmeticCoupons(sources: ExternalItemSources, tuning: MarketplaceTuning): CosmeticCouponBuildResult {
  const defs: LocalizedItemDef[] = [];
  const coupons: Array<readonly [number, CouponAction]> = [];
  const listings: MarketplaceListing[] = [];
  const skinCouponIds: number[] = [];
  const decalCouponIds: number[] = [];
  const attachableCouponIds: number[] = [];

  const sortedDecors = [...sources.decorCoupons].sort((a, b) => a.itemdefId - b.itemdefId);
  for (const decor of sortedDecors) {
    const built = buildSingleDecorCoupon(decor, tuning);
    defs.push(built.def);
    coupons.push([decor.itemdefId, built.action]);
    listings.push(built.listing);
    if (decor.kind === 'skin') skinCouponIds.push(decor.itemdefId);
    else if (decor.kind === 'decal') decalCouponIds.push(decor.itemdefId);
    else attachableCouponIds.push(decor.itemdefId);
  }

  const sortedUnlocks = [...sources.unlockCoupons].sort((a, b) => a.itemdefId - b.itemdefId);
  for (const unlock of sortedUnlocks) {
    const built = buildSingleUnlockCoupon(unlock, tuning);
    defs.push(built.def);
    coupons.push([unlock.itemdefId, built.action]);
    listings.push(built.listing);
  }

  const workshopStubs = [...sources.workshopItemdefIds]
    .sort((a, b) => a - b)
    .map((workshopId) => makeLocalizedItemDef(workshopId, {
      type: 'item',
      marketable: false,
      item_quality: 1,
      tags: 'type:craft_part;devItem:yes;hideDesc:yes',
      icon_url: '!#ui/gameuiskin#item_type_craftpart.svg',
    }, { en: `Workshop Component #${workshopId}`, zh: `工坊组件 #${workshopId}` }, { en: '', zh: '' }));

  return { defs, coupons, listings, skinCouponIds, decalCouponIds, attachableCouponIds, workshopStubs };
}

function buildSingleDecorCoupon(decor: MarketplaceDecorCoupon, tuning: MarketplaceTuning): {
  readonly def: LocalizedItemDef;
  readonly action: CouponAction;
  readonly listing: MarketplaceListing;
} {
  const { gjnCents, quality } = cosmeticCouponPrice(tuning, decor.kind, decor.resourceKey);
  const color = QUALITY_COLORS[quality] ?? '';
  const hashName = `${decor.kind}_${decor.itemdefId}`;
  const def = makeLocalizedItemDef(decor.itemdefId, {
    type: 'item',
    marketable: true,
    market_hash_name: hashName,
    item_quality: quality,
    name_color: color,
    tags: `type:${decor.kind}`,
    meta: `resource:t="${decor.resourceKey}"\nresourceType:t="${decor.kind}"`,
    icon_url: ICON_BY_KIND[decor.kind],
  }, decor.name, {
    en: `Coupon for ${decor.kind}: ${decor.name.en}.`,
    zh: `${LABEL_ZH_BY_KIND[decor.kind]}：${decor.name.zh}。`,
  });
  const action: CouponAction = { kind: 'decor', decorKind: decor.kind, resourceKey: decor.resourceKey };
  const listing: MarketplaceListing = {
    itemdefId: decor.itemdefId,
    marketHashName: hashName,
    category: decor.kind,
    gjnCostCents: gjnCents,
    quality,
    nameColor: color,
    title: decor.name,
    subtitle: { en: `${decor.kind} coupon`, zh: LABEL_ZH_BY_KIND[decor.kind] },
    targetKey: decor.resourceKey,
  };
  return { def, action, listing };
}

function buildSingleUnlockCoupon(unlock: MarketplaceUnlockCoupon, tuning: MarketplaceTuning): {
  readonly def: LocalizedItemDef;
  readonly action: CouponAction;
  readonly listing: MarketplaceListing;
} {
  const { gjnCents, quality } = cosmeticCouponPrice(tuning, 'unlock', unlock.unlockId);
  const color = QUALITY_COLORS[quality] ?? '';
  const hashName = `unlock_${unlock.itemdefId}`;
  const def = makeLocalizedItemDef(unlock.itemdefId, {
    type: 'item',
    marketable: true,
    market_hash_name: hashName,
    item_quality: quality,
    name_color: color,
    tags: 'type:unlock',
    meta: `unlock:t="${unlock.unlockId}"`,
    icon_url: '!#ui/gameuiskin#item_type_unlock.svg',
  }, unlock.name, {
    en: `Coupon for unlock: ${unlock.name.en}.`,
    zh: `头像/收藏解锁兑换券：${unlock.name.zh}。`,
  });
  const action: CouponAction = { kind: 'unlock', unlockId: unlock.unlockId };
  const listing: MarketplaceListing = {
    itemdefId: unlock.itemdefId,
    marketHashName: hashName,
    category: 'unlock',
    gjnCostCents: gjnCents,
    quality,
    nameColor: color,
    title: unlock.name,
    subtitle: { en: 'Profile icon / unlock coupon', zh: '头像与解锁兑换券' },
    targetKey: unlock.unlockId,
  };
  return { def, action, listing };
}
