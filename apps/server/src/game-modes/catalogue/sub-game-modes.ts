/**
 * Stock 2.61.0.37 sub-game-modes (`secondGameModesPanel`, `scripts/matching/matchinggamemodes.nut:28-42`
 * and `scripts/events/secondgamemodesutils.nut:25-30, 355-390, 606-654`):
 *
 * Each sub-mode shares its parent mode's `name` and `economicName` (`matchinggamemodes.nut:74-77, 93`
 * and `config/unlocks.blk` `title_prowler_in_the_night`), while carrying its stock `tag` prefix so:
 * - `matchingGameModes.notifyGmChanged()` excludes it from the top-level mode drawer (`isSubGameMode`);
 * - `mapPreferencesParams.getMapsListImpl()` excludes it from the parent mode's map-ban list;
 * - `secondGameModesUtils.nut` binds each toggle strictly to the matching `economicName` (Ground RB
 *   only gets Night Battles; Air RB gets Nuclear Escalation, Tactical Skies, and Bullet Hell; Naval
 *   AB/RB get Enduring Confrontation; Ground AB and Air AB get none);
 * - `queueEvent.nut` includes or excludes its `gameModeId` in `match.enqueue` `game_modes_list`.
 */
import { UNLIMITED_RESPAWNS } from '../mode-definition.ts';
import type { GameModeDeclaration } from './game-mode-declaration.ts';
import {
  AIR_REALISTIC_MISSIONS,
  BULLET_HELL_MISSIONS,
  GROUND_BATTLE_MISSIONS,
  NAVAL_EC_MISSIONS,
  NUCLEAR_ESCALATION_MISSIONS,
} from './mission-pools.ts';

/** Protocol thresholds defined in `scripts/events/secondgamemodesutils.nut:25-30`. */
const MIN_MRANK_NIGHT_BATTLES = 27;
const MIN_MRANK_SMALL_TEAMS = 27;
const MIN_MRANK_BULLET_HELL = 22;
const MIN_CRAFTS_BULLET_HELL = 2;
const MIN_MRANK_NUCLEAR_ESCALATION = 23;
const MIN_MRANK_NAVAL_EC = 7;

export const SUB_GAME_MODES: readonly GameModeDeclaration[] = [
  {
    gameModeId: 101,
    name: 'tank_event_in_random_battles_historical',
    tag: 'regular_with_night_tank_realistic',
    economicName: 'tank_random_battles_historical_base',
    locName: 'missions/tank_event_in_random_battles_historical',
    difficulty: 'realistic',
    displayType: 'random_battle',
    minQueueMrank: MIN_MRANK_NIGHT_BATTLES,
    environmentOverride: 'Night',
    requiredClass: 'tank',
    allowedClasses: ['tank', 'aircraft', 'helicopter'],
    missions: GROUND_BATTLE_MISSIONS,
  },
  {
    gameModeId: 102,
    name: 'air_realistic',
    tag: 'small_teams_air_realistic',
    economicName: 'air_realistic',
    locName: 'missions/air_event_historical',
    difficulty: 'realistic',
    displayType: 'random_battle',
    multiSlot: false,
    teamSizeOverride: { min: 6, max: 12 },
    minQueueMrank: MIN_MRANK_SMALL_TEAMS,
    isSmallTeams: true,
    requiredClass: 'aircraft',
    allowedClasses: ['aircraft'],
    missions: AIR_REALISTIC_MISSIONS,
  },
  {
    gameModeId: 103,
    name: 'air_realistic',
    tag: 'nuclear_escalation_air_realistic',
    economicName: 'air_realistic',
    locName: 'missions/air_event_historical',
    difficulty: 'realistic',
    displayType: 'random_battle',
    allowedCraftMinMrank: { aircraft: MIN_MRANK_NUCLEAR_ESCALATION },
    minQueueMrank: MIN_MRANK_NUCLEAR_ESCALATION,
    maxRespawns: UNLIMITED_RESPAWNS,
    // mission_settings.mission in mis.vromfs.bin gamedata/missions/cta/planes/nuclear_escalation/.
    missionRuleKeys: [
      'customHUD', 'nuclearEscalationStage1', 'nuclearEscalationStage2', 'nuclearEscalationStage3',
      'useSpawnDelay', 'afterRespawnDelaySec', 'overrideMaxActiveUnitsWeight', 'scheduleBasedGmUpdateMaxInterval',
      'disableFallingTrees', 'alwaysSendAllyGMData', 'isAlwaysShowCollectiveDetectedUnits', 'useAIForCollectiveDetection',
      'allowToChooseHUDIconPreset', 'showAIKilllog', 'showUnitTooltipOnMap', 'disableMfdForPrevgenConsoles',
      'clientReplayMaxSizeMb', 'timeToLoseInstantDetection', 'showTacticalMapCellSize',
    ],
    requiredClass: 'aircraft',
    allowedClasses: ['aircraft'],
    missions: NUCLEAR_ESCALATION_MISSIONS,
  },
  {
    gameModeId: 104,
    name: 'air_realistic',
    tag: 'bullet_hell_air_realistic',
    economicName: 'air_realistic',
    locName: 'missions/air_event_historical',
    difficulty: 'realistic',
    displayType: 'random_battle',
    minCraftsToPlay: MIN_CRAFTS_BULLET_HELL,
    // Bullet Hell uses cannons and permits only compatible secondary equipment.
    allowBotAircraftLoadouts: false,
    allowedCraftMinMrank: { aircraft: MIN_MRANK_BULLET_HELL },
    minQueueMrank: MIN_MRANK_BULLET_HELL,
    requiredClass: 'aircraft',
    allowedClasses: ['aircraft'],
    missions: BULLET_HELL_MISSIONS,
  },
  {
    gameModeId: 105,
    name: 'ship_event_in_random_battles_arcade',
    tag: 'naval_ec_ab_ship_arcade',
    economicName: 'ship_event_in_random_battles_arcade',
    locName: 'missions/ship_event_arcade',
    difficulty: 'arcade',
    displayType: 'random_battle',
    allowedCraftMinMrank: { ship: MIN_MRANK_NAVAL_EC },
    minQueueMrank: MIN_MRANK_NAVAL_EC,
    requiredClass: 'ship',
    allowedClasses: ['ship', 'aircraft'],
    missions: NAVAL_EC_MISSIONS,
  },
  {
    gameModeId: 106,
    name: 'ship_event_in_random_battles_realistic',
    tag: 'naval_ec_rb_ship_realistic',
    economicName: 'ship_event_in_random_battles_realistic',
    locName: 'missions/ship_event_historical',
    difficulty: 'realistic',
    displayType: 'random_battle',
    allowedCraftMinMrank: { ship: MIN_MRANK_NAVAL_EC },
    minQueueMrank: MIN_MRANK_NAVAL_EC,
    requiredClass: 'ship',
    allowedClasses: ['ship', 'aircraft'],
    missions: NAVAL_EC_MISSIONS,
  },
];
