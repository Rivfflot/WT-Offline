/**
 * Random battles: shown in the game-mode selection. Names are the stock ones the UI scripts
 * know (scripts/events/eventInfo.nut eventIdsForMainGameModeList,
 * scripts/gameModes/gameModeManagerState.nut, scripts/gameModes/psnActivities.nut); display
 * names are the game's "missions/<mode>_event_<difficulty>" texts (lang menu_events.csv);
 * economic names of ground and naval modes are the ones the leaderboard scripts use
 * (scripts/leaderboard/leaderboardCategoryType.nut).
 */
import type { GameModeDeclaration } from './game-mode-declaration.ts';
import { AIR_BATTLE_MISSIONS, GROUND_BATTLE_MISSIONS, NAVAL_BATTLE_MISSIONS } from './mission-pools.ts';

const AIR = { requiredClass: 'aircraft', allowedClasses: ['aircraft'], missions: AIR_BATTLE_MISSIONS } as const;
const GROUND = { requiredClass: 'tank', allowedClasses: ['tank', 'aircraft', 'helicopter'], missions: GROUND_BATTLE_MISSIONS } as const;
const NAVAL = { requiredClass: 'ship', allowedClasses: ['ship', 'aircraft'], missions: NAVAL_BATTLE_MISSIONS } as const;

export const RANDOM_BATTLES: readonly GameModeDeclaration[] = [
  {
    gameModeId: 1, name: 'air_arcade', economicName: 'air_arcade', locName: 'missions/air_event_arcade',
    difficulty: 'arcade', displayType: 'random_battle', ...AIR,
  },
  {
    gameModeId: 2, name: 'air_realistic', economicName: 'air_realistic', locName: 'missions/air_event_historical',
    difficulty: 'realistic', displayType: 'random_battle', ...AIR,
  },
  {
    gameModeId: 3, name: 'tank_event_in_random_battles_arcade', economicName: 'tank_arcade',
    locName: 'missions/tank_event_in_random_battles_arcade', difficulty: 'arcade', displayType: 'random_battle', ...GROUND,
  },
  {
    gameModeId: 4, name: 'tank_event_in_random_battles_historical', economicName: 'tank_realistic',
    locName: 'missions/tank_event_in_random_battles_historical', difficulty: 'realistic', displayType: 'random_battle', ...GROUND,
  },
  {
    gameModeId: 5, name: 'ship_event_in_random_battles_arcade', economicName: 'test_ship_arcade',
    locName: 'missions/ship_event_arcade', difficulty: 'arcade', displayType: 'random_battle', ...NAVAL,
  },
  {
    gameModeId: 6, name: 'ship_event_in_random_battles_realistic', economicName: 'test_ship_realistic',
    locName: 'missions/ship_event_historical', difficulty: 'realistic', displayType: 'random_battle', ...NAVAL,
  },
];
