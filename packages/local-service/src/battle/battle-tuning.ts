/**
 * Typed reader for `tuning/battle.jsonc`: offline Silver Lions and Research Points
 * multipliers, LocalMP slot and bot counts, matchmaking BR window, coalition pairing
 * rules, and early-leave win-inference weights.
 */
import { TuningError, type TuningReader } from '../tuning/tuning-reader.ts';

export interface BattleTuning {
  readonly rewardMultiplierSilverLions: number;
  readonly rewardMultiplierResearchPoints: number;
  readonly maxPlayers: number;
  readonly maxBots: number;
  readonly smallTeamsMaxPlayers: number;
  readonly subModeChance: number;
  readonly brSpreadMrank: number;
  readonly botPoolLimitPerType: number;
  readonly rbCoalitionMinCountries: number;
  readonly rbCoalitionMaxCountries: number;
  readonly rbGroundMixedChance: number;
  readonly rbAirMixedChance: number;
  readonly rbNavalMixedChance: number;
  readonly simColdWarMinMrank: number;
  readonly tankBotRespawns: number;
  readonly airBotRespawns: number;
  readonly earlyLeaveTicketWeight: number;
  readonly earlyLeaveKillWeight: number;
}

export function readBattleTuning(reader: TuningReader): BattleTuning {
  const maxPlayers = reader.int('maxPlayers', { min: 2, max: 64 });
  const maxBots = reader.int('maxBots', { min: 1, max: 63 });
  if (maxBots >= maxPlayers) {
    throw new TuningError(`tuning file battle.jsonc: maxBots (${maxBots}) must be less than maxPlayers (${maxPlayers})`);
  }
  const smallTeamsMaxPlayers = reader.int('smallTeamsMaxPlayers', { min: 2, max: 64 });
  if (smallTeamsMaxPlayers > maxPlayers) {
    throw new TuningError(
      `tuning file battle.jsonc: smallTeamsMaxPlayers (${smallTeamsMaxPlayers}) must not exceed maxPlayers (${maxPlayers})`,
    );
  }
  const rbCoalitionMinCountries = reader.int('rbCoalitionMinCountries', { min: 1, max: 10 });
  const rbCoalitionMaxCountries = reader.int('rbCoalitionMaxCountries', { min: 1, max: 10 });
  if (rbCoalitionMaxCountries < rbCoalitionMinCountries) {
    throw new TuningError(
      `tuning file battle.jsonc: rbCoalitionMaxCountries (${rbCoalitionMaxCountries}) must be at least rbCoalitionMinCountries (${rbCoalitionMinCountries})`,
    );
  }
  const earlyLeaveTicketWeight = reader.number('earlyLeaveTicketWeight', { min: 0, max: 1 });
  const earlyLeaveKillWeight = reader.number('earlyLeaveKillWeight', { min: 0, max: 1 });
  if (earlyLeaveTicketWeight + earlyLeaveKillWeight <= 0) {
    throw new TuningError('tuning file battle.jsonc: earlyLeaveTicketWeight + earlyLeaveKillWeight must be positive');
  }
  return {
    rewardMultiplierSilverLions: reader.number('rewardMultiplierSilverLions', { min: 0, max: 100 }),
    rewardMultiplierResearchPoints: reader.number('rewardMultiplierResearchPoints', { min: 0, max: 100 }),
    maxPlayers,
    maxBots,
    smallTeamsMaxPlayers,
    subModeChance: reader.number('subModeChance', { min: 0, max: 1 }),
    brSpreadMrank: reader.int('brSpreadMrank', { min: 0, max: 12 }),
    botPoolLimitPerType: reader.int('botPoolLimitPerType', { min: 4, max: 200 }),
    rbCoalitionMinCountries,
    rbCoalitionMaxCountries,
    rbGroundMixedChance: reader.number('rbGroundMixedChance', { min: 0, max: 1 }),
    rbAirMixedChance: reader.number('rbAirMixedChance', { min: 0, max: 1 }),
    rbNavalMixedChance: reader.number('rbNavalMixedChance', { min: 0, max: 1 }),
    simColdWarMinMrank: reader.int('simColdWarMinMrank', { min: 0, max: 40 }),
    tankBotRespawns: reader.int('tankBotRespawns', { min: 1, max: 10 }),
    airBotRespawns: reader.int('airBotRespawns', { min: 1, max: 10 }),
    earlyLeaveTicketWeight,
    earlyLeaveKillWeight,
  };
}
