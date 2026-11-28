/**
 * The `EULT_NEW_STREAK` user logs of a settled battle's awards. The stock debriefing lists them
 * on its left (scripts/debriefing/debriefingModal.nut awardsListsConfig.streaks: type
 * EULT_NEW_STREAK, unlockType UNLOCKABLE_STREAK) and builds each from the body's unlockId,
 * unlockType, stage, wp and exp (scripts/unlocks/unlocks.nut buildLogUnlockData).
 *
 * Constants registered by aces.exe 2.61.0.37: EULT_NEW_STREAK = 18 (0x1a5577f),
 * UNLOCKABLE_STREAK = 21 (0x1a55185).
 */
import type { BlkBlock, BlkParam } from '@wto/blk';
import { appendUserLog } from '../profile/profile-trophies-log.ts';
import { serverTimeNow, serverTimeToUnixSeconds } from '../profile/server-time.ts';
import type { BattleSession } from './battle-session-store.ts';
import type { AwardedStreak } from './battle-streaks.ts';

const EULT_NEW_STREAK = 18;
const UNLOCKABLE_STREAK = 21;

export function appendStreakLogs(profile: BlkBlock, session: Pick<BattleSession, 'roomId'>, streaks: readonly AwardedStreak[]): void {
  const timeSec = serverTimeToUnixSeconds(serverTimeNow());
  for (const streak of streaks) {
    const bodyParams: BlkParam[] = [
      { name: 'unlockId', value: { type: 'string', value: streak.id } },
      { name: 'unlockType', value: { type: 'int', value: UNLOCKABLE_STREAK } },
      ...(streak.stage !== undefined ? [{ name: 'stage', value: { type: 'int' as const, value: streak.stage } }] : []),
      { name: 'wp', value: { type: 'int', value: streak.wp } },
      { name: 'exp', value: { type: 'int', value: streak.exp } },
    ];
    appendUserLog(profile, { type: EULT_NEW_STREAK, timeSec, roomId: session.roomId, bodyParams });
  }
}
