/** Build the offline Air Realistic rotation from the stock mission variants and ranked airfield imports. */
import { AIR_HISTORICAL_MISSION_FOLDER, type MissionHeader } from '../game-data/datasets/multiplayer-missions.ts';

interface MissionRankRange {
  readonly minMRank: number;
  readonly maxMRank: number;
}

export interface MissionRotationRanks {
  readonly byMission: ReadonlyMap<string, readonly MissionRankRange[]>;
  readonly maxMrank: number;
}

export function airRealisticMissionRanks(selected: readonly MissionHeader[], fixedLayoutMaxMrank: number): MissionRotationRanks {
  const historical = selected.filter((mission) => mission.path.startsWith(AIR_HISTORICAL_MISSION_FOLDER)
    && !mission.airfieldLayoutProblem && !mission.locName?.split(';').includes('missions/air_newbie'));
  const byMission = new Map<string, readonly MissionRankRange[]>();

  const topRankStarts = historical.flatMap((mission) => mission.airfieldLayouts.flatMap((layout) =>
    layout.tier === 'top' ? [layout.minMRank] : []));
  if (topRankStarts.length === 0) return { byMission, maxMrank: 0 };
  const belowTopMax = Math.min(...topRankStarts) - 1;
  let maxMrank = 0;
  for (const mission of historical) {
    const ranges = mission.airfieldLayouts.length === 0
      ? [{ minMRank: 0, maxMRank: Math.min(fixedLayoutMaxMrank, belowTopMax) }]
      : mission.airfieldLayouts.map(({ tier, minMRank, maxMRank }) => ({
          minMRank,
          maxMRank: tier === 'top' ? maxMRank : Math.min(maxMRank, belowTopMax),
        }));
    const supported = mergeRankRanges(ranges);
    if (supported.length === 0) continue;
    byMission.set(mission.name, supported);
    maxMrank = Math.max(maxMrank, supported.at(-1)!.maxMRank);
  }
  return { byMission, maxMrank };
}

function mergeRankRanges(ranges: readonly MissionRankRange[]): MissionRankRange[] {
  const sorted = ranges.filter(({ minMRank, maxMRank }) => minMRank <= maxMRank).sort((a, b) => a.minMRank - b.minMRank);
  const merged: MissionRankRange[] = [];
  for (const range of sorted) {
    const previous = merged.at(-1);
    if (previous && range.minMRank <= previous.maxMRank + 1) {
      merged[merged.length - 1] = { minMRank: previous.minMRank, maxMRank: Math.max(previous.maxMRank, range.maxMRank) };
    } else {
      merged.push(range);
    }
  }
  return merged;
}
