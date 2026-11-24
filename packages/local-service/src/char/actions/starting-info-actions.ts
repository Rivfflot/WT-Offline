/**
 * The new player's first choice (implementation notes, step 6).
 *
 * The stock "first choice" window (gui.vromfs.bin scripts/firstChoice/unitTypeChoiceHandler.nut,
 * clnSetStartingInfo) sends cln_set_starting_info with:
 *   country:t       the country picked
 *   unitType:i      the vehicle type picked
 *   unlock:t        repeated: every country, and "chosen_unit_type_<type>" for the type picked
 *   batchTrainCrew{ trainCrew{ crewId:i unitName:t } ... }   the vehicle for every crew slot
 *                   ("" leaves the slot empty)
 * The login script waits until the vehicle type counts as chosen, which the client reads as
 * the unlock "chosen_unit_type_<type>" being earned (scripts/unit/unitTypesList.nut
 * isFirstChosen). The client applies the answer as a profile update
 * (GameSaveData::onAsyncEconTransComplete -> onUpdateProfile, job type 13), so the answer is
 * the whole updated profile.
 *
 * The country picked is also recorded as chosen ("chosen_country_<country>", defined in
 * config/unlocks.blk). The stock scripts start the base tutorial by force for a player who
 * has a chosen vehicle type but no chosen country (scripts/tutorials.nut checkTutorialOnStart:
 * needAutoStartTutorial = !hasRunTutorialDialog(), which is false while
 * scripts/user/newbieTutorialDisplay.nut reqFirstCountryChoice() holds). With the country
 * chosen, they offer the tutorial instead, which the player may skip (local verification; the
 * skip itself is the feature AllowedToSkipBaseTutorials, set by the build).
 */
import { findBlock, findParam, type BlkBlock } from '@wto/blk';
import type { AccountStore } from '../../accounts/account-store.ts';
import { clientProfile } from '../../profile/client-profile.ts';
import { crewOf, putVehicleInCrew } from '../../profile/profile-crews.ts';
import { addUnlock } from '../../profile/profile-unlocks.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { CharActionHandler } from '../char-action.ts';
import { withAccount } from './account-context.ts';

interface CrewVehicle {
  readonly crewId: number;
  readonly vehicle: string;
}

export function setStartingInfo(profiles: PlayerProfiles, accounts: AccountStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const payload = context.payload;
    if (!payload) return { kind: 'error', code: 'BAD_PARAMS' };
    const unlocks = payload.params.flatMap((param) => (param.name === 'unlock' && param.value.type === 'string' ? [param.value.value] : []));
    const country = findParam(payload, 'country')?.value;
    const crews = crewVehicles(findBlock(payload, 'batchTrainCrew'));
    if (unlocks.length === 0 || crews === undefined || country?.type !== 'string' || !country.value.startsWith('country_')) {
      return { kind: 'error', code: 'BAD_PARAMS' };
    }
    unlocks.push(`chosen_${country.value}`);

    const current = profiles.profileOf(account.userId);
    if (crews.some(({ crewId }) => crewOf(current, crewId) === undefined)) return { kind: 'error', code: 'BAD_PARAMS' };

    const profile = profiles.update(account.userId, (saved) => {
      for (const unlock of unlocks) addUnlock(saved, unlock);
      for (const { crewId, vehicle } of crews) {
        if (vehicle !== '') putVehicleInCrew(crewOf(saved, crewId)!, vehicle);
      }
    });
    return { kind: 'data', blk: clientProfile(profile, account) };
  });
}

/** The crew slots of batchTrainCrew, or undefined when an entry is malformed. */
function crewVehicles(batch: BlkBlock | undefined): CrewVehicle[] | undefined {
  if (!batch) return [];
  const result: CrewVehicle[] = [];
  for (const entry of batch.blocks) {
    if (entry.name !== 'trainCrew') continue;
    const crewId = findParam(entry, 'crewId')?.value;
    const vehicle = findParam(entry, 'unitName')?.value;
    if (crewId?.type !== 'int' || vehicle?.type !== 'string') return undefined;
    result.push({ crewId: crewId.value, vehicle: vehicle.value });
  }
  return result;
}
