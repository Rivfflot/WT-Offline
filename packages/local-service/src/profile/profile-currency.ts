/**
 * The player's money in the profile (implementation notes; read by aces.exe 2.61.0.37
 * 0x919060):
 *
 *   warpointsPos:i64   silver lions earned in total
 *   warpointsNeg:i64   silver lions spent in total
 *   goldBalance:i      golden eagles (read and written as a 32-bit integer, 0x91b570 / 0x91b5cb)
 *
 * The silver lion balance is warpointsPos - warpointsNeg; setting it keeps the amount spent
 * and adjusts the amount earned.
 */
import { findParam, setParam, type BlkBlock } from '@wto/blk';

const EARNED = 'warpointsPos';
const SPENT = 'warpointsNeg';
const GOLD = 'goldBalance';
const MAX_GOLD = 0x7fffffff;

export interface Balance {
  readonly silverLions: number;
  readonly goldenEagles: number;
}

export function balanceOf(profile: BlkBlock): Balance {
  return { silverLions: numberParam(profile, EARNED) - numberParam(profile, SPENT), goldenEagles: numberParam(profile, GOLD) };
}

export function setSilverLions(profile: BlkBlock, amount: number): void {
  requireAmount(amount, Number.MAX_SAFE_INTEGER);
  setParam(profile, EARNED, { type: 'int64', value: BigInt(amount + numberParam(profile, SPENT)) });
}

export function setGoldenEagles(profile: BlkBlock, amount: number): void {
  requireAmount(amount, MAX_GOLD);
  setParam(profile, GOLD, { type: 'int', value: amount });
}

function numberParam(profile: BlkBlock, name: string): number {
  const value = findParam(profile, name)?.value;
  if (value?.type === 'int64') return Number(value.value);
  return value?.type === 'int' ? value.value : 0;
}

function requireAmount(amount: number, max: number): void {
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > max) throw new RangeError(`amount out of range: ${amount}`);
}
