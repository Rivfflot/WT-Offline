/**
 * Walk char.vromfs.bin config/shop.blk: one top-level block per country, below it branches,
 * columns, groups and vehicles. Shared by the datasets that need the
 * per-vehicle shop entries.
 */
import type { BlkBlock } from '@wto/blk';
import type { DatasetSource } from './dataset.ts';

export const SHOP = 'config/shop.blk';

/** Every shop entry by name; the first entry wins when a name repeats. Non-vehicle entries are included and simply never looked up. */
export function shopEntriesByName(source: DatasetSource): Map<string, BlkBlock> {
  const entries = new Map<string, BlkBlock>();
  for (const country of source.readBlk('char.vromfs.bin', SHOP).blocks) {
    for (const entry of entriesBelow(country)) if (!entries.has(entry.name)) entries.set(entry.name, entry);
  }
  return entries;
}

/** The countries in tech-tree order (the top-level block names). */
export function shopCountryNames(source: DatasetSource): string[] {
  return source.readBlk('char.vromfs.bin', SHOP).blocks.map((block) => block.name);
}

function entriesBelow(block: BlkBlock): BlkBlock[] {
  return block.blocks.flatMap((child) => [child, ...entriesBelow(child)]);
}
