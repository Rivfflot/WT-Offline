/** Char action names mapped to their handlers (full list of names: research-data/char_actions_37.json). */
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { CharActionHandler } from '../char-action.ts';
import { initialMeta, legacyUserData } from './online-init-actions.ts';

export interface ActionDependencies {
  readonly profiles: PlayerProfiles;
}

export function actionTable(deps: ActionDependencies): ReadonlyMap<string, CharActionHandler> {
  return new Map<string, CharActionHandler>([
    ['cln_get_initial_meta', initialMeta()],
    ['cln_legacy_get_userdata', legacyUserData(deps.profiles)],
  ]);
}
