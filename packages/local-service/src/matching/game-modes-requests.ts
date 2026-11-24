/**
 * The game-mode requests of the matching server (gui.vromfs.bin
 * scripts/matching/matchingGameModes.nut, docs/implementation notes):
 *
 * - wtmm_static.fetch_game_modes_digest {timeout}: answered with "modes", the list of
 *   game-mode ids. After login the script asks for it, then fetches the modes it names.
 * - match.fetch_game_modes_info {byId: [ids], asString: true, timeout}: the script asks for
 *   at most 5 ids at a time and reads "modes_str", a JSON array of mode definitions
 *   (game-modes/mode-definition.ts). local verification logged exactly these parameters.
 *
 * Five failed digest fetches sign the player out, so both answers must always be well formed.
 */
import type { GameModes } from '../game-modes/game-modes.ts';
import type { MatchingRequestHandler } from './matching-requests.ts';

export function gameModeRequests(gameModes: GameModes): [string, MatchingRequestHandler][] {
  return [
    ['wtmm_static.fetch_game_modes_digest', () => ({ modes: gameModes.ids() })],
    ['match.fetch_game_modes_info', (request, session) => {
      const { byId, asString } = request.params;
      const ids = Array.isArray(byId) ? byId.filter((id): id is number => typeof id === 'number') : [];
      const modes = gameModes.definitions(ids);
      session.note(`${modes.length} of ${ids.length} requested modes`);
      return asString === false ? { modes } : { modes_str: JSON.stringify(modes) };
    }],
  ];
}
