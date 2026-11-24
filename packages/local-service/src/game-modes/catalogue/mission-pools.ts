/**
 * The mission pools of the regular battle modes, by vehicle class. Categories come from
 * char.vromfs.bin config/mislist.blk ("skirmish"); the vehicle-type requirement keeps only
 * missions that say the class is allowed.
 *
 * Missions made for the newbie modes (names containing "newbie") stay out: the offline
 * version has no newbie restriction (local verification, docs/implementation notes).
 */
import type { MissionSelection } from './game-mode-declaration.ts';

const NEWBIE_MISSIONS = /newbie/i;

export const AIR_BATTLE_MISSIONS: MissionSelection = {
  categories: ['air_dom', 'airfield_dom', 'ground_strike', 'base_dom', 'air_conq'],
  requireAllowed: ['aircraft'],
  exclude: NEWBIE_MISSIONS,
};

export const GROUND_BATTLE_MISSIONS: MissionSelection = {
  categories: ['air_ground_Dom', 'air_ground_Conq', 'air_ground_Bttl'],
  requireAllowed: ['tank'],
  exclude: NEWBIE_MISSIONS,
};

export const NAVAL_BATTLE_MISSIONS: MissionSelection = {
  categories: ['air_naval_Dom', 'air_naval_Conq', 'air_naval_Tdm'],
  requireAllowed: ['ship'],
  exclude: NEWBIE_MISSIONS,
};
