/**
 * Random battles: shown in the game-mode selection. Names are the stock ones the UI scripts
 * know (scripts/events/eventInfo.nut eventIdsForMainGameModeList,
 * scripts/gameModes/gameModeManagerState.nut, scripts/gameModes/psnActivities.nut); display
 * names are the game's "missions/<mode>_event_<difficulty>" texts (lang menu_events.csv).
 * Economic names are the keys the game's per-event tables use: char.vromfs.bin config/rank.blk
 * ExpSkillBonus{} and aces.vromfs.bin config/gameplay.blk RandomSpawnUnits{}, which the stock
 * scripts read through getEventEconomicName (scripts/statistics/mpstatistics.nut,
 * scripts/unit/randomunitsforceweapon.nut).
 *
 * `minMRankForSmallTeamsBattles` (27 = BR 10.0, Air RB) and `minMRankForNightBattles`
 * (27 = BR 10.0, Ground RB) come from `scripts/events/secondgamemodesutils.nut:25-26`,
 * `scripts/unlocks/personalunlocks.nut:12`, and `config/unlocks.blk` (`title_prowler_in_the_night`).
 */
import type { GameModeDeclaration } from './game-mode-declaration.ts';
import { AIR_BATTLE_MISSIONS, AIR_REALISTIC_MISSIONS, GROUND_BATTLE_MISSIONS, NAVAL_BATTLE_MISSIONS } from './mission-pools.ts';

const AIR_REALISTIC_SMALL_TEAMS_MIN_MRANK = 27;
const GROUND_REALISTIC_NIGHT_MIN_MRANK = 27;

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
    difficulty: 'realistic', displayType: 'random_battle', multiSlot: false,
    ...AIR, missions: AIR_REALISTIC_MISSIONS, minMRankForSmallTeamsBattles: AIR_REALISTIC_SMALL_TEAMS_MIN_MRANK,
  },
  {
    gameModeId: 3, name: 'tank_event_in_random_battles_arcade', economicName: 'tank_event_in_random_battles_arcade',
    locName: 'missions/tank_event_in_random_battles_arcade', difficulty: 'arcade', displayType: 'random_battle', ...GROUND,
  },
  {
    gameModeId: 4, name: 'tank_event_in_random_battles_historical', economicName: 'tank_random_battles_historical_base',
    locName: 'missions/tank_event_in_random_battles_historical', difficulty: 'realistic', displayType: 'random_battle',
    minMRankForNightBattles: GROUND_REALISTIC_NIGHT_MIN_MRANK, ...GROUND,
  },
  {
    gameModeId: 5, name: 'ship_event_in_random_battles_arcade', economicName: 'ship_event_in_random_battles_arcade',
    locName: 'missions/ship_event_arcade', difficulty: 'arcade', displayType: 'random_battle', ...NAVAL,
  },
  {
    gameModeId: 6, name: 'ship_event_in_random_battles_realistic', economicName: 'ship_event_in_random_battles_realistic',
    locName: 'missions/ship_event_historical', difficulty: 'realistic', displayType: 'random_battle', ...NAVAL,
  },
];
