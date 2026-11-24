/** The offline version's game modes (docs/implementation notes; implementation notes J). */
import type { GameModeDeclaration } from './game-mode-declaration.ts';
import { PVE_BATTLES } from './pve-battles.ts';
import { RANDOM_BATTLES } from './random-battles.ts';
import { SIMULATOR_BATTLES } from './simulator-battles.ts';
import { SPECIAL_EVENTS } from './special-events.ts';

export const GAME_MODE_CATALOGUE: readonly GameModeDeclaration[] = checked([
  ...RANDOM_BATTLES,
  ...SIMULATOR_BATTLES,
  ...PVE_BATTLES,
  ...SPECIAL_EVENTS,
]);

function checked(modes: readonly GameModeDeclaration[]): readonly GameModeDeclaration[] {
  for (const key of ['gameModeId', 'name'] as const) {
    const seen = new Set<unknown>();
    for (const mode of modes) {
      if (seen.has(mode[key])) throw new Error(`game-mode catalogue: ${key} ${String(mode[key])} is used twice`);
      seen.add(mode[key]);
    }
  }
  return modes;
}
