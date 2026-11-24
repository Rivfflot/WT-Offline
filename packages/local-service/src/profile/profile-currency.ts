/**
 * The player's money in the profile (implementation notes; read by aces.exe 2.61.0.37
 * 0x919060):
 *
 *   warpointsPos:i64   silver lions earned in total
 *   warpointsNeg:i64   silver lions spent in total
 *   goldBalance:i      golden eagles (read and written as a 32-bit integer, 0x91b570 / 0x91b5cb)
 *   gjnBalance:i64     GJN balance for the offline store and market (implementation notes;
 *                      ignored by the client when loading a profile)
 *
 * The silver lion balance is warpointsPos - warpointsNeg; setting it keeps the amount spent
 * and adjusts the amount earned.
 */
import { findParam, setParam, type BlkBlock } from '@wto/blk';

const EARNED = 'warpointsPos';
const SPENT = 'warpointsNeg';
const GOLD = 'goldBalance';
const GJN = 'gjnBalance';
const MAX_GOLD = 0x7fffffff;

export interface Balance {
  readonly silverLions: number;
  readonly goldenEagles: number;
  readonly gjn: number;
}

export function balanceOf(profile: BlkBlock): Balance {
  return {
    silverLions: numberParam(profile, EARNED) - numberParam(profile, SPENT),
    goldenEagles: numberParam(profile, GOLD),
    gjn: numberParam(profile, GJN),
  };
}

export function setSilverLions(profile: BlkBlock, amount: number): void {
  requireAmount(amount, Number.MAX_SAFE_INTEGER);
  setParam(profile, EARNED, { type: 'int64', value: BigInt(amount + numberParam(profile, SPENT)) });
}

export function setGoldenEagles(profile: BlkBlock, amount: number): void {
  requireAmount(amount, MAX_GOLD);
  setParam(profile, GOLD, { type: 'int', value: amount });
}

export function setGjn(profile: BlkBlock, amount: number): void {
  requireAmount(amount, Number.MAX_SAFE_INTEGER);
  setParam(profile, GJN, { type: 'int64', value: BigInt(amount) });
}

export function addGoldenEagles(profile: BlkBlock, amount: number): void {
  requireAmount(amount, MAX_GOLD);
  const next = Math.min(MAX_GOLD, numberParam(profile, GOLD) + amount);
  setGoldenEagles(profile, next);
}

export function addSilverLions(profile: BlkBlock, amount: number): void {
  requireAmount(amount, Number.MAX_SAFE_INTEGER);
  setParam(profile, EARNED, { type: 'int64', value: BigInt(numberParam(profile, EARNED) + amount) });
}

export function payGjn(profile: BlkBlock, amount: number): void {
  requireAmount(amount, Number.MAX_SAFE_INTEGER);
  const current = numberParam(profile, GJN);
  if (current < amount) throw new RangeError('the player cannot afford this GJN price');
  setGjn(profile, current - amount);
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
  if (price.silverLions > 0) setParam(profile, SPENT, { type: 'int64', value: BigInt(numberParam(profile, SPENT) + price.silverLions) });
  if (price.goldenEagles > 0) setGoldenEagles(profile, numberParam(profile, GOLD) - price.goldenEagles);
}

function numberParam(profile: BlkBlock, name: string): number {
  const value = findParam(profile, name)?.value;
  if (value?.type === 'int64') return Number(value.value);
  return value?.type === 'int' ? value.value : 0;
}

function requireAmount(amount: number, max: number): void {
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > max) throw new RangeError(`amount out of range: ${amount}`);
}
