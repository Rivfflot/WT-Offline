/**
 * Crew actions. The client applies the answer to each as a profile update (aces.exe
 * 2.61.0.37 GameSaveData::onAsyncEconTransComplete 0xeb5f60: job types 11 and 13 are both in
 * the profile set, mask 0x301800822fbf at 0xeb61c4), so each answers the whole updated profile.
 *
 * cln_bulk_train_aircraft (job type 13, sent with char_send_blk, 0x2991f0): put vehicles into
 * several crew slots at once; the stock slotbar sends it when the player applies a slotbar
 * preset (gui.vromfs.bin scripts/crew/crewTrain.nut batchTrainCrew). Body: the crew slot list
 * (crew-slots-payload.ts).
 *
 * cln_train_aircraft (job type 11, sent by the native chard.trainCrewAircraft, 0x299b40):
 * take a vehicle into one crew slot, or clear the slot (scripts/crew/crewTakeUnitProcess.nut),
 * or only train the crew for it (scripts/crew/crewActionsWithMsgBox.nut
 * trainCrewUnitWithoutSwitchCurrUnit). Body:
 *   aircraft:t     the vehicle; "" clears the slot
 *   idx:i          the crew id
 *   keep_curr:b    yes: train the crew for the vehicle, leave the slot as it is
 */
import { findParam, type BlkBlock } from '@wto/blk';
import type { AccountStore } from '../../accounts/account-store.ts';
import { clientProfile } from '../../profile/client-profile.ts';
import { assignCrewSlots, canAssignCrewSlots, trainCrewKeepingSlot, type CrewSlotAssignment } from '../../profile/crew-slots.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import { trainingFee } from '../../crew/crew-training.ts';
import { canAfford, pay } from '../../profile/profile-currency.ts';
import type { ResearchRules } from '../../research/research-rules.ts';
import type { CharActionHandler } from '../char-action.ts';
import { withAccount } from './account-context.ts';
import { readCrewSlots } from './crew-slots-payload.ts';

export function bulkTrainCrews(profiles: PlayerProfiles, accounts: AccountStore, rules: ResearchRules): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const assignments = context.payload && readCrewSlots(context.payload);
    const current = profiles.profileOf(account.userId);
    if (!assignments || !canAssignCrewSlots(current, assignments)) return { kind: 'error', code: 'BAD_PARAMS' };
    const fee = trainingFee(current, rules.crew, assignments);
    if (!canAfford(current, fee)) return { kind: 'error', code: 'NOT_ENOUGH_MONEY' };
    const profile = profiles.update(account.userId, (saved) => {
      pay(saved, fee);
      assignCrewSlots(saved, assignments);
    });
    return { kind: 'data', blk: clientProfile(profile, account) };
  });
}

export function trainCrew(profiles: PlayerProfiles, accounts: AccountStore, rules: ResearchRules): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const request = context.payload && readTrainCrew(context.payload);
    if (!request || (request.keepCurrent && request.vehicle === '')) return { kind: 'error', code: 'BAD_PARAMS' };
    const { keepCurrent, ...assignment } = request;
    const current = profiles.profileOf(account.userId);
    if (!canAssignCrewSlots(current, [assignment])) return { kind: 'error', code: 'BAD_PARAMS' };
    const fee = trainingFee(current, rules.crew, [assignment]);
    if (!canAfford(current, fee)) return { kind: 'error', code: 'NOT_ENOUGH_MONEY' };
    const profile = profiles.update(account.userId, (saved) => {
      pay(saved, fee);
      if (keepCurrent) trainCrewKeepingSlot(saved, assignment);
      else assignCrewSlots(saved, [assignment]);
    });
    return { kind: 'data', blk: clientProfile(profile, account) };
  });
}

function readTrainCrew(payload: BlkBlock): (CrewSlotAssignment & { readonly keepCurrent: boolean }) | undefined {
  const vehicle = findParam(payload, 'aircraft')?.value;
  const crewId = findParam(payload, 'idx')?.value;
  const keepCurrent = findParam(payload, 'keep_curr')?.value;
  if (vehicle?.type !== 'string' || crewId?.type !== 'int') return undefined;
  return { crewId: crewId.value, vehicle: vehicle.value, keepCurrent: keepCurrent?.type === 'bool' && keepCurrent.value };
}
