/**
 * Save format versions. Each change to what a save holds adds one upgrade step from the
 * previous version, so a save made by any earlier release still opens.
 */
import type { BlkBlock } from '@wto/blk';

export const CURRENT_SAVE_FORMAT = 1;

/** UPGRADES[n] turns a version n+1 profile into a version n+2 profile. */
const UPGRADES: ReadonlyArray<(profile: BlkBlock) => BlkBlock> = [];

export function upgradeSave(profile: BlkBlock, fromVersion: number): BlkBlock {
  if (!Number.isInteger(fromVersion) || fromVersion < 1 || fromVersion > CURRENT_SAVE_FORMAT) {
    throw new Error(`save format version ${fromVersion} is not supported by this version (current: ${CURRENT_SAVE_FORMAT})`);
  }
  let upgraded = profile;
  for (let version = fromVersion; version < CURRENT_SAVE_FORMAT; version++) upgraded = UPGRADES[version - 1]!(upgraded);
  return upgraded;
}
