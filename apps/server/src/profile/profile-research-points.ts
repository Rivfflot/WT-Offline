/**
 * Free research points in the profile.
 *
 * The client uses the total of the saved experience counters for its account rank.
 * Free research points are that total minus the signed `converted` counter. Both
 * values were observed in the 2.61.0.43 client's rank and free RP getters.
 * Battle rewards increase `experience`, and spending free RP increases `converted`.
 */
import { setParam, type BlkBlock } from '@wto/blk';
import { int64Field } from './blk-fields.ts';

const EARNED = 'experience';
const OTHER_EARNED = ['experienceOffline', 'valUnlocks', 'presented', 'valTrophy'] as const;
const SPENT = 'converted';

export function freeResearchPoints(profile: BlkBlock): number {
  return Number(playerExperience(profile) - int64Field(profile, SPENT));
}

/** Spend free research points the player has (callers check freeResearchPoints first). */
export function spendFreeResearchPoints(profile: BlkBlock, amount: number): void {
  setCounter(profile, SPENT, int64Field(profile, SPENT) + BigInt(amount));
}

/** Credit convertible (free) research points earned in battle (`experience:i64`). */
export function addFreeResearchPoints(profile: BlkBlock, amount: number): void {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new RangeError(`amount out of range: ${amount}`);
  if (amount > 0) setCounter(profile, EARNED, int64Field(profile, EARNED) + BigInt(amount));
}

/** Set the free research balance while keeping the experience used for rank. */
export function setFreeResearchPoints(profile: BlkBlock, amount: number): void {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new RangeError(`amount out of range: ${amount}`);
  setCounter(profile, SPENT, playerExperience(profile) - BigInt(amount));
}

export function playerExperience(profile: BlkBlock): bigint {
  return [EARNED, ...OTHER_EARNED].reduce((sum, name) => sum + int64Field(profile, name), 0n);
}

/** Set rank experience by applying the same adjustment to earned and converted RP. */
export function setPlayerExperience(profile: BlkBlock, amount: bigint): void {
  const difference = amount - playerExperience(profile);
  setCounter(profile, EARNED, int64Field(profile, EARNED) + difference);
  setCounter(profile, SPENT, int64Field(profile, SPENT) + difference);
}

function setCounter(profile: BlkBlock, name: string, amount: bigint): void {
  setParam(profile, name, { type: 'int64', value: amount });
}
