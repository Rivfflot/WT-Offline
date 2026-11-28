/**
 * Buying unlocks: ship flags, profile icons and frames, awards. The
 * unlock must have a price (config/unlocks.blk cost, costGold), not be earned yet, and the
 * offered price must match; it is then recorded as earned.
 */
import type { BlkBlock } from '@wto/blk';
import type { UnlockPrice } from '../game-data/datasets/unlock-prices.ts';
import { canAfford, pay, type Price } from '../profile/profile-currency.ts';
import { addUnlock, earnedUnlocks } from '../profile/profile-unlocks.ts';
import { ACCEPTED, refused, type RuleOutcome } from '../research/rule-outcome.ts';

export class UnlockShop {
  readonly #prices: ReadonlyMap<string, UnlockPrice>;

  constructor(prices: readonly UnlockPrice[]) {
    this.#prices = new Map(prices.map((price) => [price.id, price]));
  }

  all(): Iterable<UnlockPrice> {
    return this.#prices.values();
  }

  price(id: string): UnlockPrice | undefined {
    return this.#prices.get(id);
  }
}

export function buyUnlock(profile: BlkBlock, shop: UnlockShop, id: string, offered: Price): RuleOutcome {
  const forSale = shop.price(id);
  if (!forSale || earnedUnlocks(profile).has(id)) return refused('NOT_AVAILABLE');
  const price: Price = { silverLions: forSale.silverLions, goldenEagles: forSale.goldenEagles };
  if (price.silverLions !== offered.silverLions || price.goldenEagles !== offered.goldenEagles) return refused('PRICE_CHANGED');
  if (!canAfford(profile, price)) return refused('NOT_ENOUGH_MONEY');
  pay(profile, price);
  addUnlock(profile, id);
  return ACCEPTED;
}
