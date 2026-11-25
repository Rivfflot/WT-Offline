/**
 * Selling marketplace coupons back to the system (offline design, local verification): the player
 * gets the listing price minus `sellFeeRate` (tuning/marketplace.jsonc, default 15 % like the
 * official market's `market_fee`) credited as GJN; the coupons leave `extInventory`.
 */
import type { BlkBlock } from '@wto/blk';
import { addGjnCents } from '../profile/profile-currency.ts';
import { consumeExternalItem, externalInventoryItems } from '../profile/profile-external-inventory.ts';
import type { InventoryCatalogue } from './itemdef-catalogue.ts';

export type MarketSellOutcome =
  | { readonly ok: true; readonly creditedCents: number }
  | { readonly ok: false; readonly reason: 'NOT_FOUND' | 'NOT_ENOUGH_ITEMS' };

/** GJN hundredths the player receives for one coupon of this price. */
export function sellProceedsCents(priceCents: number, feeRate: number): number {
  return Math.floor(priceCents * (1 - feeRate));
}

export function sellMarketplaceCoupon(
  profile: BlkBlock,
  catalogue: InventoryCatalogue,
  itemdefId: number,
  quantity: number,
  feeRate: number,
): MarketSellOutcome {
  const listing = catalogue.marketplaceListing(itemdefId);
  if (!listing || !Number.isSafeInteger(quantity) || quantity < 1) return { ok: false, reason: 'NOT_FOUND' };
  const stacks = externalInventoryItems(profile).filter((item) => item.itemDefId === itemdefId);
  if (stacks.reduce((sum, item) => sum + item.quantity, 0) < quantity) return { ok: false, reason: 'NOT_ENOUGH_ITEMS' };

  let remaining = quantity;
  for (const stack of stacks) {
    if (remaining === 0) break;
    const take = Math.min(stack.quantity, remaining);
    if (!consumeExternalItem(profile, stack.itemId, take)) return { ok: false, reason: 'NOT_ENOUGH_ITEMS' };
    remaining -= take;
  }
  const credited = sellProceedsCents(listing.gjnCostCents, feeRate) * quantity;
  addGjnCents(profile, credited);
  return { ok: true, creditedCents: credited };
}
