/**
 * Keeping a player's vehicle research state consistent with owned vehicles, earned unlocks,
 * and branch research progress:
 * 1. Open ranks and earn unlocks until neither changes anything.
 * 2. Write every non-owned vehicle's status into `unitResearch`.
 * 3. Maintain `currUnit<Branch>` without overwriting an intentionally empty target while
 *    banked `exp<Branch>` is being spent inside `ShopCheckResearch`, while seeding a default
 *    target on brand-new branches (`currUnit === "" && prevUnit === "" && excessRp === 0`)
 *    and autosetting a 0-RP cursor candidate when `prevUnit !== ""` so stock
 *    `researchActions.nut` (`checkNonApprovedResearches`) opens `ShopCheckResearch`.
 */
import type { BlkBlock } from '@wto/blk';
import { ownedVehicles } from '../profile/profile-hangar.ts';
import {
  branchExcessRp,
  finishedResearch,
  researchTarget,
  setBranchExcessRp,
  setResearchTarget,
} from '../profile/profile-research-targets.ts';
import { earnedUnlocks } from '../profile/profile-unlocks.ts';
import { removeVehicleResearch, researchPointsOf, setVehicleStatus } from '../profile/profile-vehicle-research.ts';
import { pickResearchTarget } from './auto-research-target.ts';
import { openEarnedRanks } from './era-progress.ts';
import type { ResearchRules } from './research-rules.ts';
import type { TreeVehicle } from './tech-tree.ts';
import { VehicleStatus, vehicleStatuses } from './vehicle-status.ts';
import { earnVehicleUnlocks } from './vehicle-unlock-rules.ts';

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
    if (status === undefined || (status === VehicleStatus.LOCKED && researchPointsOf(profile, vehicle.name) === 0)) {
      removeVehicleResearch(profile, vehicle.name);
    } else {
      setVehicleStatus(profile, vehicle.name, status);
    }
  }

  const candidates = researchCandidates(rules, statuses);
  const unresearchedBranches = branchesWithUnresearchedTreeVehicles(rules, statuses);
  for (const { country, type } of rules.techTree.branches()) {
    const key = `${country}/${type}`;
    if (!unresearchedBranches.has(key)) {
      setBranchExcessRp(profile, country, type, 0);
    }
    const target = researchTarget(profile, country, type);
    if (target && statuses.get(target) === VehicleStatus.CAN_RESEARCH) continue;
    if (target) setResearchTarget(profile, country, type, '');

    const prev = finishedResearch(profile, country, type);
    const excess = branchExcessRp(profile, country, type);
    if (prev !== '' || excess === 0) {
      const next = pickResearchTarget(candidates.get(key) ?? [], rules.researchTuning, target || prev);
      setResearchTarget(profile, country, type, next?.name ?? '');
    }
  }
}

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

function branchesWithUnresearchedTreeVehicles(
  rules: ResearchRules,
  statuses: ReadonlyMap<string, VehicleStatus>,
): Set<string> {
  const branches = new Set<string>();
  for (const vehicle of rules.techTree.all()) {
    if (vehicle.kind !== 'research') continue;
    const status = statuses.get(vehicle.name);
    if (status === VehicleStatus.CAN_RESEARCH || status === VehicleStatus.LOCKED) {
      branches.add(`${vehicle.country}/${vehicle.type}`);
    }
  }
  return branches;
}

export function currentStatus(profile: BlkBlock, rules: ResearchRules, vehicle: string): VehicleStatus | undefined {
  return vehicleStatuses({
    profile,
    owned: ownedVehicles(profile),
    earnedUnlocks: earnedUnlocks(profile),
    techTree: rules.techTree,
  }).get(vehicle);
}
