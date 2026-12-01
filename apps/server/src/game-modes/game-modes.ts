/**
 * The game modes the local matching server offers: the catalogue's modes, each filled in
 * from the game's own files at start-up. A mode none of whose missions are in the player's
 * game files is left out (and reported), since it could not be played.
 *
 * The same object will serve the battle flow later: which missions
 * and team rules a chosen mode has.
 */
import type { MissionHeader, MultiplayerMissions } from '../game-data/datasets/multiplayer-missions.ts';
import { airRealisticMissionRanks, type MissionRotationRanks } from './air-realistic-missions.ts';
import { GAME_MODE_CATALOGUE } from './catalogue/catalogue.ts';
import type { GameModeDeclaration } from './catalogue/game-mode-declaration.ts';
import { selectMissions } from './mission-pool.ts';
import { buildModeDefinition, type ModeDefinition } from './mode-definition.ts';

export interface OfferedGameMode {
  readonly declaration: GameModeDeclaration;
  readonly missions: readonly MissionHeader[];
  readonly missionRanks?: MissionRotationRanks;
  readonly definition: ModeDefinition;
}

export class GameModes {
  readonly #byId = new Map<number, OfferedGameMode>();
  readonly #byName = new Map<string, OfferedGameMode>();
  readonly #byEconomicName = new Map<string, OfferedGameMode[]>();
  readonly #countries: readonly string[];

  constructor(missions: MultiplayerMissions, countries: readonly string[], report: (line: string) => void,
              fixedAirRealisticMaxMrank: number, catalogue: readonly GameModeDeclaration[] = GAME_MODE_CATALOGUE) {
    this.#countries = [...countries];
    for (const mode of catalogue) {
      const selected = selectMissions(mode.missions, missions);
      const name = mode.tag ?? mode.name;
      const missionRanks = mode.missions.rankByAirfieldLayout
        ? airRealisticMissionRanks(selected, fixedAirRealisticMaxMrank) : undefined;
      if (missionRanks) {
        for (const mission of selected) {
          if (mission.airfieldLayoutProblem) report(`game mode ${name}: ${mission.name} omitted: ${mission.airfieldLayoutProblem}`);
        }
      }
      const available = missionRanks ? selected.filter((mission) => missionRanks.byMission.has(mission.name)) : selected;
      if (available.length === 0) {
        const reason = missionRanks ? 'no usable top-rank airfield layouts' : 'no missions in the game files';
        report(`game mode ${name}: ${reason}, left out`);
        continue;
      }
      const offered: OfferedGameMode = {
        declaration: mode,
        missions: available,
        ...(missionRanks ? { missionRanks } : {}),
        definition: buildModeDefinition(mode, available, countries, missionRanks),
      };
      this.#byId.set(mode.gameModeId, offered);
      if (!mode.tag) this.#byName.set(mode.name, offered);
      const group = this.#byEconomicName.get(mode.economicName) ?? [];
      group.push(offered);
      this.#byEconomicName.set(mode.economicName, group);
    }
    report(`game modes: ${this.#byId.size} of ${catalogue.length} offered`);
  }

  ids(): number[] {
    return [...this.#byId.keys()];
  }

  countries(): readonly string[] {
    return this.#countries;
  }

  byId(id: number): OfferedGameMode | undefined {
    return this.#byId.get(id);
  }

  byName(name: string): OfferedGameMode | undefined {
    return this.#byName.get(name);
  }

  byEconomicName(economicName: string): readonly OfferedGameMode[] {
    return this.#byEconomicName.get(economicName) ?? [];
  }

  /** Definitions of the known ids among those asked for, in the order asked. */
  definitions(ids: readonly number[]): ModeDefinition[] {
    return ids.flatMap((id): ModeDefinition[] => {
      const offered = this.#byId.get(id);
      return offered ? [offered.definition] : [];
    });
  }
}
