/**
 * Player card actions:
 *   cln_select_title (select_current_title, aces.exe 0x1555b60): name:t; a title has to be an
 *     earned unlock (titles are unlocks), "" clears it
 *   cln_save_pilot_appearance (scripts user/profileAppearance.nut): <pilotIcon|background|frame>:t;
 *     the choices are unlock images the client already filters to the available ones
 */
import type { BlkBlock } from '@wto/blk';
import { APPEARANCE_FIELDS, setAppearance, setChosenTitle, type AppearanceField } from '../profile/profile-appearance.ts';
import { earnedUnlocks } from '../profile/profile-unlocks.ts';
import { ACCEPTED, refused, type RuleOutcome } from '../research/rule-outcome.ts';

export function chooseTitle(profile: BlkBlock, title: string): RuleOutcome {
  if (title !== '' && !earnedUnlocks(profile).has(title)) return refused('NOT_AVAILABLE');
  setChosenTitle(profile, title);
  return ACCEPTED;
}

export function saveAppearance(profile: BlkBlock, choices: readonly { field: string; image: string }[]): RuleOutcome {
  const known = choices.filter((choice): choice is { field: AppearanceField; image: string } => (APPEARANCE_FIELDS as readonly string[]).includes(choice.field));
  if (known.length === 0) return refused('BAD_PARAMS');
  for (const { field, image } of known) setAppearance(profile, field, image);
  return ACCEPTED;
}
