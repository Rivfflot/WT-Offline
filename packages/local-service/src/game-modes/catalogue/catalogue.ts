/** The offline version's game modes (docs/implementation notes; implementation notes J). */
import type { GameModeDeclaration } from './game-mode-declaration.ts';
import { PVE_BATTLES } from './pve-battles.ts';
import { RANDOM_BATTLES } from './random-battles.ts';
import { SIMULATOR_BATTLES } from './simulator-battles.ts';
import { SPECIAL_EVENTS } from './special-events.ts';
import { SUB_GAME_MODES } from './sub-game-modes.ts';

export const GAME_MODE_CATALOGUE: readonly GameModeDeclaration[] = checked([
  ...RANDOM_BATTLES,
  ...SUB_GAME_MODES,
  ...SIMULATOR_BATTLES,
  ...PVE_BATTLES,
  ...SPECIAL_EVENTS,
]);

function checked(modes: readonly GameModeDeclaration[]): readonly GameModeDeclaration[] {
  const seenIds = new Set<number>();
  const seenNameTags = new Set<string>();
  for (const mode of modes) {
    if (seenIds.has(mode.gameModeId)) {
      throw new Error(`game-mode catalogue: gameModeId ${mode.gameModeId} is used twice`);
    }
    seenIds.add(mode.gameModeId);
    const nameTag = `${mode.name}\0${mode.tag ?? ''}`;
    if (seenNameTags.has(nameTag)) {
      throw new Error(`game-mode catalogue: (${mode.name}, tag="${mode.tag ?? ''}") is used twice`);
    }
    seenNameTags.add(nameTag);
  }
  return modes;
}
