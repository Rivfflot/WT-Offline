/**
 * Bringing the research state of a profile up to date. The char
 * server keeps it current online; the local server does it whenever a profile is handed out
 * or changed (profile/player-profiles.ts), so the state always follows from the facts:
 * owned vehicles, research points, earned unlocks, banked excess research points.
 */
import { ensureBlock, findBlock, findParam, setParam, type BlkBlock } from '@wto/blk';
import { ownedVehicles } from '../profile/profile-hangar.ts';
import {
  branchExcessRp,
  finishedResearch,
  researchTarget,
  setBranchExcessRp,
  setResearchTarget,
} from '../profile/profile-research-targets.ts';
import { earnedUnlocks } from '../profile/profile-unlocks.ts';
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
  let researchBlock = findBlock(profile, 'unitResearch');
  const researchEntries = new Map<string, BlkBlock>();
  if (researchBlock) {
    for (const entry of researchBlock.blocks) researchEntries.set(entry.name, entry);
  }
  const removed = new Set<string>();

  for (const vehicle of rules.techTree.all()) {
    const status = statuses.get(vehicle.name);
    const entry = researchEntries.get(vehicle.name);
    const expParam = entry && findParam(entry, 'exp')?.value;
    const rp = expParam?.type === 'int64' ? Number(expParam.value) : (expParam?.type === 'int' ? expParam.value : 0);

    if (status === undefined || (status === VehicleStatus.LOCKED && rp === 0)) {
      if (entry) {
        removed.add(vehicle.name);
        researchEntries.delete(vehicle.name);
      }
    } else {
      let target = entry;
      if (!target) {
        researchBlock ??= ensureBlock(profile, 'unitResearch');
        target = { name: vehicle.name, params: [], blocks: [] };
        researchBlock.blocks.push(target);
        researchEntries.set(vehicle.name, target);
      }
      setParam(target, 'unitStatus', { type: 'int', value: status });
    }
  }

  if (removed.size > 0 && researchBlock) {
    researchBlock.blocks = researchBlock.blocks.filter((entry) => !removed.has(entry.name));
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
