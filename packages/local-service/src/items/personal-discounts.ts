/**
 * What active personal discounts take off a vehicle's price, the
 * same way the client prices it (wp_get_cost -> aces.exe 2.61.0.37 0x9158a0, key lookup 0x908590).
 *
 * Every active discount item is looked up in its "buy" category; the largest percentage wins.
 * Inside one item, keys are tried in this order and a later match replaces an earlier one
 * ("premium" = the vehicle has a golden eagle price):
 *   all, all_premium (premium only), rank<N> (premium: rank<N>_premium), <country>,
 *   <country>_premium (premium only), <country>_rank<N> (premium: <country>_rank<N>_premium),
 *   aircrafts{ <vehicle> }
 * The price is then cut by floor(price x percent / 100) in both currencies.
 *
 * The client keeps each item's own discountsDesc (items/<uid>/discountsDesc), so the lookup
 * reads the copy in the profile. A purchase made with a discount counts against the item that
 * gave it (purchasesCount); when it reaches purchasesMaxCount the item is used up.
 */
import { findBlock, findParam, setParam, type BlkBlock } from '@wto/blk';
import { activeUids, itemRecord, removeItem } from '../profile/profile-items.ts';
import type { Price } from '../profile/profile-currency.ts';
import type { TreeVehicle } from '../research/tech-tree.ts';

const BUY = 'buy';

export interface VehicleDiscount {
  readonly percent: number;
  /** The active item that gives it; undefined when there is no discount. */
  readonly uid?: string;
}

export function vehicleDiscount(profile: BlkBlock, vehicle: TreeVehicle): VehicleDiscount {
  let best: VehicleDiscount = { percent: 0 };
  for (const uid of activeUids(profile, 'itemActiveDiscounts')) {
    const description = itemRecord(profile, uid);
    const category = description && findBlock(findBlock(description, 'discountsDesc') ?? emptyBlock(), BUY);
    if (!category) continue;
    const percent = percentFor(category, vehicle);
    if (percent > best.percent) best = { percent, uid };
  }
  return best;
}

export function discountedPrice(price: Price, percent: number): Price {
  if (percent <= 0) return price;
  return { silverLions: cut(price.silverLions, percent), goldenEagles: cut(price.goldenEagles, percent) };
}

/** Count a purchase against the discount item that gave the discount. */
export function recordDiscountUse(profile: BlkBlock, uid: string): void {
  const record = itemRecord(profile, uid);
  if (!record) return;
  const used = intOf(record, 'purchasesCount') + 1;
  const allowed = intOf(record, 'purchasesMaxCount');
  if (allowed > 0 && used >= allowed) {
    removeItem(profile, uid);
    return;
  }
  setParam(record, 'purchasesCount', { type: 'int', value: used });
}

function percentFor(category: BlkBlock, vehicle: TreeVehicle): number {
  const premium = vehicle.goldenEagles > 0;
  const suffix = premium ? '_premium' : '';
  const keys = [
    'all',
    ...(premium ? ['all_premium'] : []),
    ...(vehicle.rank > 0 ? [`rank${vehicle.rank}${suffix}`] : []),
    vehicle.country,
    ...(premium ? [`${vehicle.country}_premium`] : []),
    ...(vehicle.rank > 0 ? [`${vehicle.country}_rank${vehicle.rank}${suffix}`] : []),
  ];
  let percent = 0;
  for (const key of keys) percent = found(category, key) ?? percent;
  const byVehicle = findBlock(category, 'aircrafts');
  return (byVehicle && found(byVehicle, vehicle.name)) ?? percent;
}

function found(block: BlkBlock, key: string): number | undefined {
  const value = findParam(block, key)?.value;
  return value?.type === 'int' && value.value >= 0 ? value.value : undefined;
}

function cut(amount: number, percent: number): number {
  return Math.max(0, amount - Math.floor((amount * percent) / 100));
}

function intOf(block: BlkBlock, name: string): number {
  const value = findParam(block, name)?.value;
  return value?.type === 'int' ? value.value : 0;
}

function emptyBlock(): BlkBlock {
  return { name: '', params: [], blocks: [] };
}
