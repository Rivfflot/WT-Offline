/**
 * What the local player's client reports while a LocalMP battle runs (matching request
 * `wto_battle.fact`, matching/battle-live-requests.ts), kept to announce battle awards the moment
 * they are earned, as the battle server does online. The settlement does not use it: it settles
 * the full report the client sends after the battle (battle-report.ts), so a lost live message
 * only costs a banner.
 */
import type { ReportedCombatEvent, BattleLife, FeedKill } from './battle-report.ts';

export interface LiveBattleLog {
  readonly events: ReportedCombatEvent[];
  readonly lives: BattleLife[];
  readonly feed: FeedKill[];
  readonly nuclearStrikes: number[];
  /** Keys of the awards already announced (battle-streaks.ts AwardedStreak.key). */
  readonly announced: Set<string>;
}

export class BattleLiveLogs {
  readonly #logs = new Map<string, LiveBattleLog>();
  readonly #maxRetained: number;

  constructor(maxRetained: number) {
    this.#maxRetained = Math.max(1, maxRetained);
  }

  of(sessionId: string): LiveBattleLog {
    let log = this.#logs.get(sessionId);
    if (!log) {
      log = { events: [], lives: [], feed: [], nuclearStrikes: [], announced: new Set() };
      this.#logs.set(sessionId, log);
      while (this.#logs.size > this.#maxRetained) this.#logs.delete(this.#logs.keys().next().value!);
    }
    return log;
  }
}
