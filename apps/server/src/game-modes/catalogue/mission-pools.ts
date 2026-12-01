/**
 * The mission pools of the regular battle modes, by vehicle class. Categories come from
 * char.vromfs.bin config/mislist.blk ("skirmish"); the vehicle-type requirement keeps only
 * missions that say the class is allowed.
 *
 * Exclude missions whose names contain "newbie" from the standard offline mission pools.
 *
 */
import type { MissionSelection } from './game-mode-declaration.ts';

const NEWBIE_MISSIONS = /newbie/i;

export const AIR_BATTLE_MISSIONS: MissionSelection = {
  categories: ['air_dom', 'airfield_dom', 'ground_strike', 'base_dom', 'air_conq'],
  requireAllowed: ['aircraft'],
  exclude: NEWBIE_MISSIONS,
};

export const AIR_REALISTIC_MISSIONS: MissionSelection = {
  categories: ['base_dom'],
  requireAllowed: ['aircraft'],
  exclude: NEWBIE_MISSIONS,
  rankByAirfieldLayout: true,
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

export const BULLET_HELL_MISSIONS: MissionSelection = {
  categories: ['bullet_hell'],
  requireAllowed: ['aircraft'],
};

export const NUCLEAR_ESCALATION_MISSIONS: MissionSelection = {
  categories: ['nuclear_escalation'],
  requireAllowed: ['aircraft'],
};

export const NAVAL_EC_MISSIONS: MissionSelection = {
  categories: ['naval_n2m'],
  requireAllowed: ['ship'],
};
