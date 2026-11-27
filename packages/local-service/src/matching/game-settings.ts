/**
 * Static matching-server feature flags (`wtmm_static.fetch_game_settings`,
 * `scripts/matching/matchinggamesettings.nut` -> `scripts/user/matchingfeature.nut`).
 *
 * Stock `matchingfeature.nut` defaults `hasChat`, `hasBattleChatModeAll`, and
 * `hasBattleChatModeTeam` to `false` until `wtmm_static.fetch_game_settings` returns
 * `features.<key> = true`. Enabling them lets DaRG `hudLogs.nut` and the built-in
 * LocalMP host chat dispatcher (`aces.exe` 0x154f540 -> 0x133ba10) accept in-battle
 * All/Team/Squad chat and quick-radio voice messages.
 */
import type { MatchingRequestHandler } from './matching-requests.ts';

export const fetchGameSettings: MatchingRequestHandler = () => ({
  features: {
    hasChat: true,
    hasMenuChat: true,
    hasBattleChatModeAll: true,
    hasBattleChatModeTeam: true,
    hasBattleChatModeSquad: true,
    hasMenuChatMPlobby: true,
  },
});
