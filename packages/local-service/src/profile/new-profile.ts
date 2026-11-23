/**
 * A new account's profile. The starting content is Gaijin's own new-account template from
 * the player's game files (config/default_user.blk), copied as it is.
 */
import type { BlkBlock } from '@wto/blk';

export function newProfile(template: BlkBlock): BlkBlock {
  return structuredClone(template);
}
