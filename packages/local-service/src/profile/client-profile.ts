/**
 * The profile as the char service hands it to the client: the saved profile plus the
 * account data the char server keeps outside the profile.
 *
 * charDrivenNick: the client reads the player's nick from this top-level string when it
 * loads a profile (name looked up at aces.exe 2.61.0.37 0x8fe0aa, value stored at 0x91874d).
 * A profile without it clears the nick, and the online initialisation then fails with
 * "[CONNECT] nick is empty" and error 0x81110017 (0x164e5cf), as seen in the lab runs.
 * The nick belongs to the account, so it is added here rather than kept in the save.
 */
import { setParam, type BlkBlock } from '@wto/blk';
import type { Account } from '../accounts/account-store.ts';

export function clientProfile(saved: BlkBlock, account: Account): BlkBlock {
  const profile = structuredClone(saved);
  setParam(profile, 'charDrivenNick', { type: 'string', value: account.nick });
  return profile;
}
