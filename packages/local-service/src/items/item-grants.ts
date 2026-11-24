/**
 * Giving the player classic items: purchases, the save editor and,
 * later, rewards all go through here.
 *
 * Items that stack (canPacked: universal spares) are kept as one uid whose instCount grows;
 * every other piece gets its own uid with instCount 1, because activation works per uid (the
 * scripts activate uids[0] and the client marks a whole uid active), so pieces under one uid
 * could not be activated one at a time.
 *
 * Expiry: expiredTimeH hours from now, but not after expiredAt (scripts items/itemsBase.nut
 * takes the earlier of the two).
 */
import type { BlkBlock, BlkParam } from '@wto/blk';
import type { DiscountDefinition, ItemDefinition } from '../game-data/datasets/item-catalogue.ts';
import { addItem, ownedItems, setItemCount, type NewItem } from '../profile/profile-items.ts';
import { hoursToTicks, serverTimeFromUnixMs, type ServerTime } from '../profile/server-time.ts';

export function grantItem(profile: BlkBlock, item: ItemDefinition, pieces: number, now: ServerTime): void {
  if (!Number.isSafeInteger(pieces) || pieces < 1) throw new RangeError(`pieces out of range: ${pieces}`);
  if (item.stacks) {
    const stack = ownedItems(profile).find((owned) => owned.id === item.name);
    if (stack) {
      setItemCount(profile, stack.uid, stack.count + pieces);
      return;
    }
    addItem(profile, newItem(item, pieces, now), now);
    return;
  }
  for (let piece = 0; piece < pieces; piece++) addItem(profile, newItem(item, 1, now), now);
}

/** When an item given now expires, or undefined for never. */
export function expiryOf(item: ItemDefinition, now: ServerTime): ServerTime | undefined {
  const fromLifetime = item.lifetimeHours !== undefined ? now + hoursToTicks(item.lifetimeHours) : undefined;
  const fixed = item.expiresAt !== undefined ? serverTimeFromUnixMs(item.expiresAt) : undefined;
  if (fromLifetime === undefined) return fixed;
  if (fixed === undefined) return fromLifetime;
  return fixed < fromLifetime ? fixed : fromLifetime;
}

function newItem(item: ItemDefinition, count: number, now: ServerTime): NewItem {
  const expiresAt = expiryOf(item, now);
  return {
    id: item.name,
    type: item.type,
    count,
    ...(expiresAt !== undefined ? { expiresAt } : {}),
    ...typeFields(item),
  };
}

/** Per-type fields a new item starts with (the client's readers: implementation notes). */
function typeFields(item: ItemDefinition): { params?: BlkParam[]; blocks?: BlkBlock[] } {
  if (item.type === 'wager') return { params: [intParam('numWins', 0), intParam('numBattles', 0), intParam('wager', 0)] };
  if (item.type === 'personalDiscounts' && item.discount) {
    return {
      params: [intParam('purchasesCount', 0), intParam('purchasesMaxCount', item.discount.maxPurchases)],
      blocks: [discountDescription(item.discount)],
    };
  }
  return {};
}

/** discountsDesc{ <category>{ <key>:i aircrafts{ <vehicle>:i } } }, as config/items.blk has it. */
function discountDescription(discount: DiscountDefinition): BlkBlock {
  return {
    name: 'discountsDesc',
    params: [],
    blocks: discount.categories.map((category) => ({
      name: category.name,
      params: Object.entries(category.keys).map(([key, percent]) => intParam(key, percent)),
      blocks: Object.keys(category.vehicles).length
        ? [{ name: 'aircrafts', params: Object.entries(category.vehicles).map(([vehicle, percent]) => intParam(vehicle, percent)), blocks: [] }]
        : [],
    })),
  };
}

function intParam(name: string, value: number): BlkParam {
  return { name, value: { type: 'int', value } };
}
