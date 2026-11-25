/**
 * Marketplace vehicle coupon definitions (`shop.blk` `marketplaceItemdefId`, 233 vehicles in
 * 2.61.0.37; implementation notes).
 */
import type { LocalizedText } from '../../game-data/datasets/unit-names.ts';
import type { CatalogueVehicle } from '../../game-data/datasets/vehicle-catalogue.ts';
import { vehicleTypeOfClass } from '../../research/vehicle-types.ts';
import {
  makeLocalizedItemDef,
  QUALITY_COLORS,
  type CouponAction,
  type LocalizedItemDef,
  type MarketplaceListing,
} from '../itemdef-types.ts';

export const MARKET_VEHICLE_GJN_BY_RANK: Readonly<Record<number, number>> = {
  1: 8,
  2: 14,
  3: 22,
  4: 35,
  5: 48,
  6: 59,
  7: 69,
  8: 75,
};

export interface VehicleCouponBuildResult {
  readonly defs: readonly LocalizedItemDef[];
  readonly coupons: ReadonlyArray<readonly [number, CouponAction]>;
  readonly listings: readonly MarketplaceListing[];
  /** Marketplace vehicles sorted deterministically by (rank, country, name). */
  readonly sortedVehicles: readonly CatalogueVehicle[];
}

export function buildVehicleCoupons(
  vehicles: readonly CatalogueVehicle[],
  unitNames: Readonly<Record<string, LocalizedText>>,
): VehicleCouponBuildResult {
  const defs: LocalizedItemDef[] = [];
  const coupons: Array<readonly [number, CouponAction]> = [];
  const listings: MarketplaceListing[] = [];

  const sortedVehicles = vehicles
    .filter((vehicle) => vehicle.marketplaceItemdefId !== undefined)
    .sort((a, b) => (a.rank - b.rank) || a.country.localeCompare(b.country) || a.name.localeCompare(b.name));

  for (const vehicle of sortedVehicles) {
    const id = vehicle.marketplaceItemdefId!;
    const unitTitle = unitNames[vehicle.name] ?? { en: vehicle.name, zh: vehicle.name };
    const quality = vehicle.rank >= 6 ? 4 : vehicle.rank >= 4 ? 3 : 2;
    const color = QUALITY_COLORS[quality] ?? '45aacc';
    const gjnCost = MARKET_VEHICLE_GJN_BY_RANK[vehicle.rank] ?? 45;
    const tagType = unitClassTag(vehicle.unitClass);

    defs.push(makeLocalizedItemDef(id, {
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
    }));
    coupons.push([id, { kind: 'vehicle', unitName: vehicle.name, parts: vehicle.parts }]);
    listings.push({
      itemdefId: id,
      marketHashName: vehicle.name,
      category: 'vehicle',
      gjnCost,
      quality,
      nameColor: color,
      title: unitTitle,
      subtitle: { en: `Rank ${vehicle.rank} ${tagType}`, zh: `${vehicle.rank} 级载具兑换券` },
      country: vehicle.country,
      unitClass: marketUnitClassOf(vehicle.unitClass),
      rank: vehicle.rank,
      targetKey: vehicle.name,
    });
  }

  return { defs, coupons, listings, sortedVehicles };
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
