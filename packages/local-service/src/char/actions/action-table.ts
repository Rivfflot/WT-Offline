/** Char action names mapped to their handlers (full list of names: research-data/char_actions_37.json). */
import type { AccountStore } from '../../accounts/account-store.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { CharActionHandler } from '../char-action.ts';
import { acceptEula } from './agreement-actions.ts';
import { bulkTrainCrews, trainCrew } from './crew-actions.ts';
import { entitlementsFull, initialMeta, legacyUserData } from './online-init-actions.ts';
import { setStartingInfo } from './starting-info-actions.ts';

export interface ActionDependencies {
  readonly profiles: PlayerProfiles;
  readonly accounts: AccountStore;
}

export function actionTable(deps: ActionDependencies): ReadonlyMap<string, CharActionHandler> {
  return new Map<string, CharActionHandler>([
    ['cln_get_initial_meta', initialMeta()],
    ['cln_upd_entitlements_full', entitlementsFull(deps.profiles, deps.accounts)],
    ['cln_legacy_get_userdata', legacyUserData(deps.profiles, deps.accounts)],
    ['cln_accept_eula', acceptEula(deps.profiles, deps.accounts)],
    ['cln_set_starting_info', setStartingInfo(deps.profiles, deps.accounts)],
    ['cln_bulk_train_aircraft', bulkTrainCrews(deps.profiles, deps.accounts)],
    ['cln_train_aircraft', trainCrew(deps.profiles, deps.accounts)],
  ]);
}
