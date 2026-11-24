/**
 * What the offline game-mode catalogue declares about one mode (docs/implementation notes,
 * 3.3). Everything else in a mode definition is derived from the game's own files.
 */

/** Vehicle classes, named as the stock UI names unit types in event craft rules (scripts/unit/baseUnitTypes.nut). */
export type UnitClass = 'aircraft' | 'tank' | 'ship' | 'helicopter';

export type ModeDifficulty = 'arcade' | 'realistic' | 'simulator';

/**
 * Where the stock UI shows the mode (scripts/events/eventDisplayType.nut): random_battle
 * and pve_battle in the game-mode selection, regular in the events window.
 */
export type DisplayType = 'random_battle' | 'pve_battle' | 'regular';

/** Which multiplayer missions (game-data/datasets/multiplayer-missions.ts) the mode rotates. */
export interface MissionSelection {
  /** Categories of config/mislist.blk; only listed categories are used, whatever their flags. */
  readonly categories: readonly string[];
  /** The mission must state that these vehicle classes are allowed. */
  readonly requireAllowed: readonly UnitClass[];
  /** Keep only missions whose name matches. */
  readonly include?: RegExp;
  /** Drop missions whose name matches. */
  readonly exclude?: RegExp;
}

export interface GameModeDeclaration {
  /** Fixed forever: the client remembers modes by it. */
  readonly gameModeId: number;
  /** The stock name where the game has one (docs/implementation notes). */
  readonly name: string;
  readonly economicName: string;
  /** A single key of the game's localization (a composite key makes the stock UI log an error). */
  readonly locName: string;
  readonly difficulty: ModeDifficulty;
  readonly displayType: DisplayType;
  /** Events-window chapter; only for modes shown there. */
  readonly chapter?: string;
  /** The vehicle class a player must bring; the mode is greyed out without one. */
  readonly requiredClass: UnitClass;
  readonly allowedClasses: readonly UnitClass[];
  readonly missions: MissionSelection;
}
