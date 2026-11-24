/**
 * The game modes the local matching server offers: the catalogue's modes, each filled in
 * from the game's own files at start-up. A mode none of whose missions are in the player's
 * game files is left out (and reported), since it could not be played.
 *
 * The same object will serve the battle flow later (docs/implementation notes): which missions
 * and team rules a chosen mode has.
 */
import type { MultiplayerMissions } from '../game-data/datasets/multiplayer-missions.ts';
import { GAME_MODE_CATALOGUE } from './catalogue/catalogue.ts';
import type { GameModeDeclaration } from './catalogue/game-mode-declaration.ts';
import { selectMissions } from './mission-pool.ts';
import { buildModeDefinition, type ModeDefinition } from './mode-definition.ts';

export class GameModes {
  readonly #definitions = new Map<number, ModeDefinition>();

  constructor(missions: MultiplayerMissions, countries: readonly string[], report: (line: string) => void,
              catalogue: readonly GameModeDeclaration[] = GAME_MODE_CATALOGUE) {
    for (const mode of catalogue) {
      const selected = selectMissions(mode.missions, missions);
      if (selected.length === 0) {
        report(`game mode ${mode.name}: no missions in the game files, left out`);
        continue;
      }
      this.#definitions.set(mode.gameModeId, buildModeDefinition(mode, selected, countries));
    }
    report(`game modes: ${this.#definitions.size} of ${catalogue.length} offered`);
  }

  ids(): number[] {
    return [...this.#definitions.keys()];
  }

  /** Definitions of the known ids among those asked for, in the order asked. */
  definitions(ids: readonly number[]): ModeDefinition[] {
    return ids.flatMap((id): ModeDefinition[] => {
      const definition = this.#definitions.get(id);
      return definition ? [definition] : [];
    });
  }
}
