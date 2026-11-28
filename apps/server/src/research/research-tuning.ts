/** Typed content of tuning/research.jsonc: research rules the offline version decides itself. */
import { TuningError, type TuningReader } from '../tuning/tuning-reader.ts';

export const AUTO_TARGET_PICKS = ['lowestRank', 'highestRank', 'treeOrder'] as const;
export type AutoTargetPick = (typeof AUTO_TARGET_PICKS)[number];

export interface ResearchTuning {
  /** Whether finishing or buying the current target prefers its direct tech-tree successor first. */
  readonly preferLineSuccessor: boolean;
  /** Which researchable vehicle becomes the target when there is no line successor (or on a new save). */
  readonly autoTargetPick: AutoTargetPick;
}

export function readResearchTuning(file: TuningReader): ResearchTuning {
  const preferLineSuccessor = file.bool('preferLineSuccessor');
  const pick = file.string('autoTargetPick');
  if (!(AUTO_TARGET_PICKS as readonly string[]).includes(pick)) {
    throw new TuningError(`tuning file research.jsonc: autoTargetPick must be one of ${AUTO_TARGET_PICKS.join(', ')} (found ${JSON.stringify(pick)})`);
  }
  return { preferLineSuccessor, autoTargetPick: pick as AutoTargetPick };
}
