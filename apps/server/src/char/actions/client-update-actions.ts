/**
 * `cln_update` (aces.exe 2.61.0.37 0x29f3ee, job type 3 -> `onUpdateProfile`):
 * triggered by `save_online_single_job` when the client marks seen user logs as disabled
 * (`scripts/userLog/userlogUtils.nut` `disableSeenUserlogs`, tag 223) or updates hangar
 * auto-repair / auto-refill / auto-buy-modifications and map preferences. Answers the whole
 * updated profile.
 */
import type { AccountStore } from '../../accounts/account-store.ts';
import { applyClientProfileUpdate } from '../../profile/profile-client-settings.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import { ACCEPTED } from '../../research/rule-outcome.ts';
import type { CharActionHandler } from '../char-action.ts';
import { ruleAction } from './rule-answer.ts';

export function clientUpdateAction(profiles: PlayerProfiles, accounts: AccountStore): CharActionHandler {
  return ruleAction(profiles, accounts, (payload) => (profile) => {
    applyClientProfileUpdate(profile, payload);
    return ACCEPTED;
  });
}
