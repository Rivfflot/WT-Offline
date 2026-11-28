/**
 * Events shown in the events window.
 *
 * The Great War: the two First World War missions of the "test" category of
 * config/mislist.blk (great_war_Dom, great_war_inv_Dom). Display name: the game's
 * "loading_bg/login_layer_the_great_war" text.
 */
import type { GameModeDeclaration } from './game-mode-declaration.ts';

export const SPECIAL_EVENTS: readonly GameModeDeclaration[] = [
  {
    gameModeId: 31, name: 'great_war_event', economicName: 'great_war_event', locName: 'loading_bg/login_layer_the_great_war',
    difficulty: 'arcade', displayType: 'regular', chapter: 'special_events',
    requiredClass: 'tank', allowedClasses: ['tank', 'aircraft'],
    missions: { categories: ['test'], requireAllowed: ['tank'], include: /^great_war_/i },
  },
];
