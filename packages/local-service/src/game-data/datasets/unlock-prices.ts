/**
 * Dataset: the unlocks that can be bought: ship flags, profile icons
 * and frames, awards, some achievements.
 *
 * char.vromfs.bin config/unlocks.blk: unlockable{ id:t type:t cost:i costGold:i mode{...} ... }.
 * Only unlocks with a positive cost or costGold are recorded.
 */
import type { BlkBlock } from '@wto/blk';
import { numberField, stringField } from './blk-fields.ts';
import type { Dataset } from './dataset.ts';

const UNLOCKS = 'config/unlocks.blk';

export interface UnlockPrice {
  readonly id: string;
  readonly silverLions: number;
  readonly goldenEagles: number;
}

export const unlockPrices: Dataset<readonly UnlockPrice[]> = {
  id: 'unlock-prices',
  version: 1,
  extract: (source) => source.readBlk('char.vromfs.bin', UNLOCKS).blocks.flatMap(priceOf),
};

function priceOf(entry: BlkBlock): UnlockPrice[] {
  const id = stringField(entry, 'id');
  const silverLions = Math.max(0, numberField(entry, 'cost') ?? 0);
  const goldenEagles = Math.max(0, numberField(entry, 'costGold') ?? 0);
  if (id === undefined || (silverLions === 0 && goldenEagles === 0)) return [];
  return [{ id, silverLions, goldenEagles }];
}
