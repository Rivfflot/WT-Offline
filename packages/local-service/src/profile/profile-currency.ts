/**
 * The player's money in the profile (implementation notes; read by aces.exe 2.61.0.37
 * 0x919060):
 *
 *   warpointsPos:i64   silver lions earned in total
 *   warpointsNeg:i64   silver lions spent in total
 *   goldBalance:i      golden eagles (read and written as a 32-bit integer, 0x91b570 / 0x91b5cb)
 *   gjnBalanceCents:i64  GJN balance in hundredths (GJN prices have two decimals, like the USD
 *                        price they equal); offline store and market only (implementation notes section
 *                        5.1), the client ignores it
 *
 * The silver lion balance is warpointsPos - warpointsNeg; setting it keeps the amount spent
 * and adjusts the amount earned.
 */
import { setParam, type BlkBlock } from '@wto/blk';
import { intField } from './blk-fields.ts';

const EARNED = 'warpointsPos';
const SPENT = 'warpointsNeg';
const GOLD = 'goldBalance';
const GJN = 'gjnBalanceCents';
const MAX_GOLD = 0x7fffffff;

export interface Balance {
  readonly silverLions: number;
  readonly goldenEagles: number;
  /** GJN in hundredths. */
  readonly gjnCents: number;
}

export function balanceOf(profile: BlkBlock): Balance {
  return {
    silverLions: intField(profile, EARNED) - intField(profile, SPENT),
    goldenEagles: intField(profile, GOLD),
    gjnCents: intField(profile, GJN),
  };
}

export function setSilverLions(profile: BlkBlock, amount: number): void {
  requireAmount(amount, Number.MAX_SAFE_INTEGER);
  setParam(profile, EARNED, { type: 'int64', value: BigInt(amount + intField(profile, SPENT)) });
}

export function setGoldenEagles(profile: BlkBlock, amount: number): void {
  requireAmount(amount, MAX_GOLD);
  setParam(profile, GOLD, { type: 'int', value: amount });
}

export function setGjnCents(profile: BlkBlock, amount: number): void {
  requireAmount(amount, Number.MAX_SAFE_INTEGER);
  setParam(profile, GJN, { type: 'int64', value: BigInt(amount) });
}

export function addGoldenEagles(profile: BlkBlock, amount: number): void {
  requireAmount(amount, MAX_GOLD);
  const next = Math.min(MAX_GOLD, intField(profile, GOLD) + amount);
  setGoldenEagles(profile, next);
}

export function addSilverLions(profile: BlkBlock, amount: number): void {
  requireAmount(amount, Number.MAX_SAFE_INTEGER);
  setParam(profile, EARNED, { type: 'int64', value: BigInt(intField(profile, EARNED) + amount) });
}

export function addGjnCents(profile: BlkBlock, amount: number): void {
  requireAmount(amount, Number.MAX_SAFE_INTEGER);
  setGjnCents(profile, intField(profile, GJN) + amount);
}

export function payGjnCents(profile: BlkBlock, amount: number): void {
  requireAmount(amount, Number.MAX_SAFE_INTEGER);
  const current = intField(profile, GJN);
  if (current < amount) throw new RangeError('the player cannot afford this GJN price');
  setGjnCents(profile, current - amount);
}

/** A price in the two in-game currencies. */
export interface Price {
  readonly silverLions: number;
  readonly goldenEagles: number;
}

export function canAfford(profile: BlkBlock, price: Price): boolean {
  const balance = balanceOf(profile);
  return balance.silverLions >= price.silverLions && balance.goldenEagles >= price.goldenEagles;
}

/** Pay a price the player can afford (callers check canAfford first): silver lions count as spent, golden eagles leave the balance. */
export function pay(profile: BlkBlock, price: Price): void {
  requireAmount(price.silverLions, Number.MAX_SAFE_INTEGER);
  requireAmount(price.goldenEagles, MAX_GOLD);
  if (!canAfford(profile, price)) throw new RangeError('the player cannot afford this price');
  if (price.silverLions > 0) setParam(profile, SPENT, { type: 'int64', value: BigInt(intField(profile, SPENT) + price.silverLions) });
  if (price.goldenEagles > 0) setGoldenEagles(profile, intField(profile, GOLD) - price.goldenEagles);
}

function requireAmount(amount: number, max: number): void {
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > max) throw new RangeError(`amount out of range: ${amount}`);
}
