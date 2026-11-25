/**
 * Bringing the research state of a profile up to date. The char
 * server keeps it current online; the local service does it whenever a profile is handed out
 * or changed (profile/player-profiles.ts), so the state always follows from the facts:
 * owned vehicles, research points, earned unlocks.
 *
 * 1. Open ranks and earn unlocks until neither changes anything (an unlock can give a vehicle,
 *    a vehicle can open a rank, a rank can earn an unlock).
 * 2. Write every vehicle's status into unitResearch: owned vehicles have no entry, locked
 *    vehicles only keep one while they hold research points.
 * 3. Keep every branch researching while it can: a target that is no
 *    longer researchable (bought, researched, ...) is replaced, and a branch without one gets
 *    one, picked by auto-research-target.ts; "" only when nothing can be researched.
 */
import type { BlkBlock } from '@wto/blk';
import { pickResearchTarget } from './auto-research-target.ts';
import type { TreeVehicle } from './tech-tree.ts';
import { ownedVehicles } from '../profile/profile-hangar.ts';
import { finishedResearch, researchTarget, setResearchTarget } from '../profile/profile-research-targets.ts';
import { earnedUnlocks } from '../profile/profile-unlocks.ts';
import { removeVehicleResearch, researchPointsOf, setVehicleStatus } from '../profile/profile-vehicle-research.ts';
import { openEarnedRanks } from './era-progress.ts';
import type { ResearchRules } from './research-rules.ts';
import { earnVehicleUnlocks } from './vehicle-unlock-rules.ts';
import { VehicleStatus, vehicleStatuses } from './vehicle-status.ts';

/** More rounds than any chain in the game data needs; stops a faulty data loop. */
const MAX_ROUNDS = 16;

export function refreshResearchState(profile: BlkBlock, rules: ResearchRules): void {
  const owned = ownedVehicles(profile);
  const earned = earnedUnlocks(profile);
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const ranksChanged = openEarnedRanks(profile, owned, rules.techTree, rules.eraRequirements);
    const unlocksChanged = earnVehicleUnlocks(profile, { earned, owned }, rules.vehicleUnlocks, rules.techTree);
    if (!ranksChanged && !unlocksChanged) break;
  }

  const statuses = vehicleStatuses({ profile, owned, earnedUnlocks: earned, techTree: rules.techTree });
  for (const vehicle of rules.techTree.all()) {
    const status = statuses.get(vehicle.name);
    if (status === undefined || (status === VehicleStatus.LOCKED && researchPointsOf(profile, vehicle.name) === 0)) removeVehicleResearch(profile, vehicle.name);
    else setVehicleStatus(profile, vehicle.name, status);
  }

  const candidates = researchCandidates(rules, statuses);
  for (const { country, type } of rules.techTree.branches()) {
    const target = researchTarget(profile, country, type);
    if (target && statuses.get(target) === VehicleStatus.CAN_RESEARCH) continue;
    const previous = target || finishedResearch(profile, country, type);
    const next = pickResearchTarget(candidates.get(`${country}/${type}`) ?? [], rules.researchTuning, previous);
    setResearchTarget(profile, country, type, next?.name ?? '');
  }
}

/**
 * The vehicles a branch target can be chosen from, by "country/type": what the stock scripts
 * offer as a research target (scripts/unit/unitStatus.nut canResearchUnit; squadron vehicles
 * have their own target, implementation notes, and are left out as scripts/shop/shopCheckResearch.nut
 * getMaxRankResearchingUnitByCountry does).
 */
function researchCandidates(rules: ResearchRules, statuses: ReadonlyMap<string, VehicleStatus>): Map<string, TreeVehicle[]> {
  const byBranch = new Map<string, TreeVehicle[]>();
  for (const vehicle of rules.techTree.all()) {
    if (vehicle.kind !== 'research' || statuses.get(vehicle.name) !== VehicleStatus.CAN_RESEARCH) continue;
    const key = `${vehicle.country}/${vehicle.type}`;
    const list = byBranch.get(key);
    if (list) list.push(vehicle);
    else byBranch.set(key, [vehicle]);
  }
  return byBranch;
}

/** The current status of one vehicle the player does not own; undefined when it is owned or unknown. */
export function currentStatus(profile: BlkBlock, rules: ResearchRules, vehicle: string): VehicleStatus | undefined {
  return vehicleStatuses({ profile, owned: ownedVehicles(profile), earnedUnlocks: earnedUnlocks(profile), techTree: rules.techTree }).get(vehicle);
}
