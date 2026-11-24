/**
 * A new account's profile: Gaijin's own new-account template from the player's game files
 * (config/default_user.blk), plus the offline starting content (starting-content.ts).
 */
import type { BlkBlock } from '@wto/blk';
import { applyStartingContent, type StartingContent } from './starting-content.ts';

export function newProfile(template: BlkBlock, content: StartingContent): BlkBlock {
  const profile = structuredClone(template);
  applyStartingContent(profile, content);
  return profile;
}
