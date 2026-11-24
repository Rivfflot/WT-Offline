/**
 * Buying decorations: cln_buy_resource with name:t, type:t (skin, decal,
 * attachable), unitName:t, cost:i, costGold:i (scripts customization/decoratorAcquire.nut).
 * A skin's key is "<unitName>/<name>". The decoration must be for sale (a positive price in
 * config/skins.blk, decals.blk or attachable.blk), not owned yet, the offered price must match;
 * it then goes into resourcesInfo.
 */
import type { BlkBlock } from '@wto/blk';
import type { DecorKind, DecorPrice } from '../game-data/datasets/decor-catalogue.ts';
import { canAfford, pay, type Price } from '../profile/profile-currency.ts';
import { addResource, ownsResource } from '../profile/profile-resources.ts';
import { ACCEPTED, refused, type RuleOutcome } from '../research/rule-outcome.ts';

export class DecorShop {
  readonly #prices: ReadonlyMap<string, DecorPrice>;

  constructor(prices: readonly DecorPrice[]) {
    this.#prices = new Map(prices.map((price) => [`${price.kind}:${price.key}`, price]));
  }

  all(): Iterable<DecorPrice> {
    return this.#prices.values();
  }

  price(kind: DecorKind, key: string): DecorPrice | undefined {
    return this.#prices.get(`${kind}:${key}`);
  }
}

export function decorKey(kind: DecorKind, name: string, vehicle: string): string {
  return kind === 'skin' ? `${vehicle}/${name}` : name;
}

export function isDecorKind(type: string): type is DecorKind {
  return type === 'skin' || type === 'decal' || type === 'attachable';
}

export function buyDecoration(profile: BlkBlock, shop: DecorShop, kind: DecorKind, key: string, offered: Price): RuleOutcome {
  const forSale = shop.price(kind, key);
  if (!forSale) return refused('NOT_AVAILABLE');
  if (ownsResource(profile, key)) return refused('NOT_AVAILABLE');
  const price: Price = { silverLions: forSale.silverLions, goldenEagles: forSale.goldenEagles };
  if (price.silverLions !== offered.silverLions || price.goldenEagles !== offered.goldenEagles) return refused('PRICE_CHANGED');
  if (!canAfford(profile, price)) return refused('NOT_ENOUGH_MONEY');
  pay(profile, price);
  addResource(profile, key, price);
  return ACCEPTED;
}
