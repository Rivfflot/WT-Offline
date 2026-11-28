/**
 * Player-versus-AI modes, shown in the game-mode selection (display type pve_battle).
 *
 * The game has no stock mode names for these; the display names are the game's own texts:
 * "chapters/assault" (Air Assault), "chapters/air_ground_PvE" (Assault) and
 * "missions/helicopter_event_arcade". Missions:
 * - air assault: the "*_survive_arcade_pve" missions of the "pve" category;
 * - ground assault: the "*battle_for_survival_8_players_pve" missions of the same category
 *   (they do not state their vehicle types, so none is required of them);
 * - helicopters: the "air_h2m" category (helicopter PvE missions).
 */
import type { GameModeDeclaration } from './game-mode-declaration.ts';

const PVE = { difficulty: 'arcade', displayType: 'pve_battle' } as const;

export const PVE_BATTLES: readonly GameModeDeclaration[] = [
  {
    gameModeId: 21, name: 'air_assault_pve', economicName: 'air_assault_pve', locName: 'chapters/assault', ...PVE,
    requiredClass: 'aircraft', allowedClasses: ['aircraft'],
    missions: { categories: ['pve'], requireAllowed: ['aircraft'], include: /_survive_arcade_pve$/i },
  },
  {
    gameModeId: 22, name: 'tank_assault_pve', economicName: 'tank_assault_pve', locName: 'chapters/air_ground_PvE', ...PVE,
    requiredClass: 'tank', allowedClasses: ['tank'],
    missions: { categories: ['pve'], requireAllowed: [], include: /battle_for_survival_8_players_pve$/i },
  },
  {
    gameModeId: 23, name: 'helicopter_pve_arcade', economicName: 'helicopter_pve_arcade', locName: 'missions/helicopter_event_arcade', ...PVE,
    requiredClass: 'helicopter', allowedClasses: ['helicopter'],
    missions: { categories: ['air_h2m'], requireAllowed: ['helicopter'] },
  },
];
