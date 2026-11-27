/**
 * Dataset: the game's multiplayer missions, as the game lists and describes them.
 *
 * - The list: char.vromfs.bin config/mislist.blk, block "skirmish". One sub-block per
 *   category (e.g. air_ground_Dom, air_dom, air_naval_Dom, pve), holding the category's
 *   flags (isDebug, isForceHidden, …) and its mission names (repeated "m").
 * - Each mission: mis.vromfs.bin gamedata/missions/…/<name lower-cased>.blk. Its
 *   mission_settings block names the map, the kind of game, the two sides' countries, the
 *   vehicle types allowed, per-difficulty overrides, and the players' spawn slots
 *   ("wing" entries of player / player_teamB). Its scalar parameters (and those of each
 *   per-difficulty "mission" sub-block) are also kept as written, with their BLK types, for
 *   the mission settings the local service sends when a battle starts.
 *
 * 2.61.0.37: 1315 missions, each name matching exactly one mission file (docs/implementation notes).
 */
import type { BlkBlock, BlkParam } from '@wto/blk';
import type { Dataset, DatasetSource } from './dataset.ts';
import { blockAt, boolFields, numberField, stringField, stringList } from './blk-fields.ts';

const MISSION_LIST = 'config/mislist.blk';
const MULTIPLAYER_SECTION = 'skirmish';
const MISSION_FOLDER = 'gamedata/missions/';

export interface MissionCategory {
  readonly name: string;
  readonly flags: Readonly<Record<string, boolean>>;
  readonly missions: readonly string[];
}

export interface MissionHeader {
  readonly name: string;
  readonly path: string;
  readonly level?: string;
  readonly type?: string;
  readonly environment?: string;
  readonly weather?: string;
  readonly locName?: string;
  readonly postfix?: string;
  readonly countryAxis?: string;
  readonly countryAllies?: string;
  readonly timeLimit?: number;
  /** As written in the mission (isAirplanesAllowed, isTanksAllowed, …); empty when the mission does not say. */
  readonly allowedUnitTypes: Readonly<Record<string, boolean>>;
  /** Difficulties the mission has its own settings for. */
  readonly difficultyOverrides: readonly string[];
  /** Spawn slots per side. */
  readonly playerSlots: { readonly teamA: number; readonly teamB: number };
  /** String, int, real and bool parameters of mission_settings.mission, in file order. */
  readonly missionParams: readonly BlkParam[];
  /** The same for each per-difficulty "mission" sub-block, keyed by its `difficulty`. */
  readonly difficultyParams: Readonly<Record<string, readonly BlkParam[]>>;
}

export interface MultiplayerMissions {
  readonly categories: readonly MissionCategory[];
  readonly missions: Readonly<Record<string, MissionHeader>>;
}

export const multiplayerMissions: Dataset<MultiplayerMissions> = {
  id: 'multiplayer-missions',
  version: 3,
  extract(source: DatasetSource): MultiplayerMissions {
    const section = blockAt(source.readBlk('char.vromfs.bin', MISSION_LIST), MULTIPLAYER_SECTION);
    if (!section) throw new Error(`${MISSION_LIST} has no "${MULTIPLAYER_SECTION}" block`);
    const categories = section.blocks.map((block): MissionCategory => ({
      name: block.name,
      flags: boolFields(block),
      missions: stringList(block, 'm'),
    }));

    const pathByName = missionPathsByLowerName(source.listFiles('mis.vromfs.bin'));
    const missions: Record<string, MissionHeader> = {};
    for (const name of categories.flatMap((category) => category.missions)) {
      if (name in missions) continue;
      const path = pathByName.get(name.toLowerCase());
      if (!path) throw new Error(`mission ${name} (${MISSION_LIST}) has no file in mis.vromfs.bin`);
      missions[name] = readHeader(name, path, source.readBlk('mis.vromfs.bin', path));
    }
    return { categories, missions };
  },
};

function missionPathsByLowerName(paths: readonly string[]): Map<string, string> {
  const byName = new Map<string, string>();
  const repeated = new Set<string>();
  for (const path of paths) {
    if (!path.startsWith(MISSION_FOLDER) || !path.endsWith('.blk')) continue;
    const name = path.slice(path.lastIndexOf('/') + 1, -'.blk'.length);
    if (byName.has(name)) repeated.add(name);
    byName.set(name, path);
  }
  for (const name of repeated) byName.delete(name);
  return byName;
}

function readHeader(name: string, path: string, document: BlkBlock): MissionHeader {
  const settings = blockAt(document, 'mission_settings');
  const mission = blockAt(settings, 'mission');
  const optional = {
    level: stringField(mission, 'level'),
    type: stringField(mission, 'type'),
    environment: stringField(mission, 'environment'),
    weather: stringField(mission, 'weather'),
    locName: stringField(mission, 'locName'),
    postfix: stringField(mission, 'postfix'),
    countryAxis: stringField(mission, 'country_axis'),
    countryAllies: stringField(mission, 'country_allies'),
    timeLimit: numberField(mission, 'timeLimit'),
  };
  return {
    name,
    path,
    ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value !== undefined)),
    allowedUnitTypes: boolFields(blockAt(mission, 'allowedUnitTypes')),
    difficultyOverrides: (mission?.blocks ?? [])
      .filter((block) => block.name === 'mission')
      .flatMap((block) => stringField(block, 'difficulty') ?? []),
    playerSlots: {
      teamA: stringList(blockAt(settings, 'player'), 'wing').length,
      teamB: stringList(blockAt(settings, 'player_teamB'), 'wing').length,
    },
    missionParams: scalarParams(mission),
    difficultyParams: Object.fromEntries((mission?.blocks ?? [])
      .filter((block) => block.name === 'mission')
      .flatMap((block) => {
        const difficulty = stringField(block, 'difficulty');
        return difficulty ? [[difficulty, scalarParams(block)]] : [];
      })),
  };
}

const SCALAR_TYPES = new Set(['string', 'int', 'real', 'bool']);

/** The parameters whose values survive the dataset cache's JSON unchanged. */
function scalarParams(block: BlkBlock | undefined): BlkParam[] {
  return (block?.params ?? []).filter((param) => SCALAR_TYPES.has(param.value.type));
}
