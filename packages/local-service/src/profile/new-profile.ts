/**
 * A new account's profile: Gaijin's own new-account template from the player's game files
 * (config/default_user.blk), plus the offline starting content (starting-content.ts) and the
 * starting money. A new account online starts with 150,000 silver lions and 500 golden
 * eagles (local verification); the template has none.
 */
import type { BlkBlock } from '@wto/blk';
import { setGjn, setGoldenEagles, setSilverLions, type Balance } from './profile-currency.ts';
import { applyStartingContent, type StartingContent } from './starting-content.ts';

export const STARTING_BALANCE: Balance = { silverLions: 150_000, goldenEagles: 500, gjn: 0 };

export function newProfile(template: BlkBlock, content: StartingContent): BlkBlock {
  const profile = structuredClone(template);
  applyStartingContent(profile, content);
  setSilverLions(profile, STARTING_BALANCE.silverLions);
  setGoldenEagles(profile, STARTING_BALANCE.goldenEagles);
  setGjn(profile, STARTING_BALANCE.gjn);
  return profile;
}
