/**
 * Simulator battles: listed in the events window under the "simulation_battles" chapter,
 * which is what the stock "Simulator Battles" tile opens and what lights it up
 * (scripts/gameModes/gameModeManagerState.nut, custom_mode_fullreal).
 *
 * Air and ground use the stock names that have short display texts in the game
 * ("missions/short/air_simulation_timeDelay_battles", "missions/short/tank_random_battles_simulation");
 * the game has no stock name for naval simulator battles, so that one is named after its
 * display text "missions/ship_event_simulator". The ground economic name is the rank.blk
 * ExpSkillBonus{} key (see random-battles.ts).
 */
import type { GameModeDeclaration } from './game-mode-declaration.ts';
import { AIR_BATTLE_MISSIONS, GROUND_BATTLE_MISSIONS, NAVAL_BATTLE_MISSIONS } from './mission-pools.ts';

const SIMULATOR = { difficulty: 'simulator', displayType: 'regular', chapter: 'simulation_battles' } as const;

export const SIMULATOR_BATTLES: readonly GameModeDeclaration[] = [
  {
    gameModeId: 11, name: 'air_simulation_timeDelay_battles', economicName: 'air_simulation_timeDelay_battles',
    locName: 'missions/air_simulation_timeDelay_battles', ...SIMULATOR,
    requiredClass: 'aircraft', allowedClasses: ['aircraft'], missions: AIR_BATTLE_MISSIONS,
  },
  {
    gameModeId: 12, name: 'tank_random_battles_simulation', economicName: 'tank_event_in_random_battles_simulation',
    locName: 'missions/tank_event_in_random_battles_simulator', ...SIMULATOR,
    requiredClass: 'tank', allowedClasses: ['tank', 'aircraft', 'helicopter'], missions: GROUND_BATTLE_MISSIONS,
  },
  {
    gameModeId: 13, name: 'ship_event_simulator', economicName: 'ship_event_simulator',
    locName: 'missions/ship_event_simulator', ...SIMULATOR,
    requiredClass: 'ship', allowedClasses: ['ship', 'aircraft'], missions: NAVAL_BATTLE_MISSIONS,
  },
];
