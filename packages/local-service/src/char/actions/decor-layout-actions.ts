/**
 * Saving decal and attachable layouts. Both are sent by native functions
 * whose job types are not profile updates: cln_save_decals is type 0x1f (aces.exe 0x2a1910),
 * cln_save_attachables type 0x20 (0x2a1c30); the client takes the whole answer as its decals or
 * attachables block (GameSaveData::onAsyncEconTransComplete 0xeb7a14 / 0xeb7a45). So each answers
 * the full block of its kind after storing the request.
 *
 * Request (lab round 21): <vehicle>{ <skin>{ ... } }
 */
import type { AccountStore } from '../../accounts/account-store.ts';
import { decorLayouts, saveDecorLayouts, type DecorLayoutKind } from '../../profile/profile-decor-layouts.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { CharActionHandler } from '../char-action.ts';
import { withAccount } from './account-context.ts';

export function saveDecorLayoutsAction(profiles: PlayerProfiles, accounts: AccountStore, kind: DecorLayoutKind): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const changes = context.payload;
    if (!changes) return { kind: 'error', code: 'BAD_PARAMS' };
    const profile = profiles.update(account.userId, (saved) => saveDecorLayouts(saved, kind, changes));
    return { kind: 'data', blk: decorLayouts(profile, kind) };
  });
}
