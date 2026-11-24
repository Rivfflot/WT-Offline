/**
 * The profile as the char service hands it to the client: the saved profile plus the
 * account data and state the char server keeps outside the profile.
 *
 * charDrivenNick: the client reads the player's nick from this top-level string when it
 * loads a profile (name looked up at aces.exe 2.61.0.37 0x8fe0aa, value stored at 0x91874d).
 * A profile without it clears the nick, and the online initialisation then fails with
 * "[CONNECT] nick is empty" and error 0x81110017 (0x164e5cf), as seen in the lab runs.
 * The nick belongs to the account, so it is added here rather than kept in the save.
 *
 * serverTime:i64: the char server's clock; without it the client
 * takes the server time as 0 and every expiry and time limit is wrong.
 */
import { setParam, type BlkBlock } from '@wto/blk';
import type { Account } from '../accounts/account-store.ts';
import type { ClanStore } from '../clans/clan-store.ts';
import { serverTimeNow } from './server-time.ts';

export function clientProfile(saved: BlkBlock, account: Account, clans?: ClanStore): BlkBlock {
  const profile = structuredClone(saved);
  clans?.syncProfile(profile, account);
  setParam(profile, 'charDrivenNick', { type: 'string', value: account.nick });
  setParam(profile, 'serverTime', { type: 'int64', value: serverTimeNow() });
  return profile;
}
