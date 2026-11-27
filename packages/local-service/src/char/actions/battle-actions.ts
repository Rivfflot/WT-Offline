/**
 * Char action `cln_wto_finish_battle`: receives the client's local-battle debriefing stats
 * (`stat_get_exp()`), settles Silver Lions, Research Points, equipment refills, and
 * `EULT_SESSION_RESULT` into the player's save, and answers the updated profile.
 */
import type { AccountStore } from '../../accounts/account-store.ts';
import { parseBattleReport } from '../../battle/battle-report.ts';
import type { BattleSessionStore } from '../../battle/battle-session-store.ts';
import { settleBattle, type BattleSettlementDeps } from '../../battle/battle-settlement.ts';
import type { BattleTuning } from '../../battle/battle-tuning.ts';
import type { CrewSkillCatalogue } from '../../crew/crew-skill-rules.ts';
import type { EquipmentCatalogue } from '../../modifications/equipment-catalogue.ts';
import { clientProfile } from '../../profile/client-profile.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import type { ResearchRules } from '../../research/research-rules.ts';
import type { CharActionHandler } from '../char-action.ts';
import { withAccount } from './account-context.ts';

export interface BattleActionDependencies {
  readonly sessions: BattleSessionStore;
  readonly tuning: BattleTuning;
}

export interface FinishBattleContext {
  readonly profiles: PlayerProfiles;
  readonly accounts: AccountStore;
  readonly research: ResearchRules;
  readonly equipment: EquipmentCatalogue;
  readonly crew: CrewSkillCatalogue;
}

export function finishBattleAction(ctx: FinishBattleContext, battle: BattleActionDependencies): CharActionHandler {
  const settlementDeps: BattleSettlementDeps = {
    research: ctx.research,
    equipment: ctx.equipment,
    crew: ctx.crew,
    tuning: battle.tuning,
  };
  return (context) => withAccount(context, ctx.accounts, (account) => {
    const report = context.payload && parseBattleReport(context.payload);
    if (!report) return { kind: 'error', code: 'BAD_PARAMS' };
    const session = battle.sessions.findForUser(report.sessionId, account.userId);
    if (!session) return { kind: 'error', code: 'BAD_PARAMS' };
    if (session.settled) {
      return { kind: 'data', blk: clientProfile(ctx.profiles.profileOf(account.userId), account) };
    }
    const updated = ctx.profiles.update(account.userId, (profile) => {
      settleBattle(profile, report, session, settlementDeps);
    });
    battle.sessions.markSettled(session.sessionId);
    return { kind: 'data', blk: clientProfile(updated, account) };
  });
}
