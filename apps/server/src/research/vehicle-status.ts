/**
 * The status of each vehicle the player does not own, in
 * the order of the stock explanation of why a vehicle cannot be bought or researched
 * (gui.vromfs.bin scripts/unit/unitInfoTexts.nut getCantBuyUnitReason).
 */
import { findBlock, findParam, type BlkBlock } from '@wto/blk';
import { researchPointsOf } from '../profile/profile-vehicle-research.ts';
import type { TechTree, TreeVehicle } from './tech-tree.ts';

/** Values of shop_unit_research_status (registered from aces.exe 0x17dbc20). */
export const VehicleStatus = {
  LOCKED: 1,
  CAN_RESEARCH: 2,
  CAN_BUY: 8,
  RESEARCHED: 0x40,
} as const;
export type VehicleStatus = (typeof VehicleStatus)[keyof typeof VehicleStatus];

const UNAVAILABLE_KINDS = new Set(['part', 'hidden', 'gift', 'event']);

export interface StatusInputs {
  readonly profile: BlkBlock;
  readonly owned: ReadonlySet<string>;
  readonly earnedUnlocks: ReadonlySet<string>;
  readonly techTree: TechTree;
}

/** Status of every vehicle the player does not own. */
export function vehicleStatuses(inputs: StatusInputs): Map<string, VehicleStatus> {
  const eras = new Map<string, number>();
  const erasBlock = findBlock(inputs.profile, 'eras');
  if (erasBlock) {
    for (const param of erasBlock.params) {
      if (param.value.type === 'int') eras.set(param.name, param.value.value);
    }
  }

  const rpByVehicle = new Map<string, number>();
  const researchBlock = findBlock(inputs.profile, 'unitResearch');
  if (researchBlock) {
    for (const entry of researchBlock.blocks) {
      const value = findParam(entry, 'exp')?.value;
      if (value?.type === 'int64') rpByVehicle.set(entry.name, Number(value.value));
      else if (value?.type === 'int') rpByVehicle.set(entry.name, value.value);
    }
  }

  const statuses = new Map<string, VehicleStatus>();
  const statusOf = (vehicle: TreeVehicle): VehicleStatus => {
    let status = statuses.get(vehicle.name);
    if (status === undefined) {
      // Locked while being worked out, so a loop in the previous-vehicle data cannot recurse forever.
      statuses.set(vehicle.name, VehicleStatus.LOCKED);
      status = computeStatus(vehicle, inputs, eras, rpByVehicle, statusOfName);
      statuses.set(vehicle.name, status);
    }
    return status;
  };
  const statusOfName = (name: string): VehicleStatus | 'owned' | undefined => {
    if (inputs.owned.has(name)) return 'owned';
    const vehicle = inputs.techTree.vehicle(name);
    return vehicle && statusOf(vehicle);
  };
  for (const vehicle of inputs.techTree.all()) if (!inputs.owned.has(vehicle.name)) statusOf(vehicle);
  return statuses;
}

function computeStatus(
  vehicle: TreeVehicle,
  inputs: StatusInputs,
  eras: ReadonlyMap<string, number>,
  rpByVehicle: ReadonlyMap<string, number>,
  statusOfName: (name: string) => VehicleStatus | 'owned' | undefined,
): VehicleStatus {
  if (!vehicle.inTechTree || UNAVAILABLE_KINDS.has(vehicle.kind)) return VehicleStatus.LOCKED;
  if (vehicle.requiredUnlock && !inputs.earnedUnlocks.has(vehicle.requiredUnlock)) return VehicleStatus.LOCKED;
  if (vehicle.kind === 'premium') return VehicleStatus.CAN_BUY;
  // getCantBuyUnitReason skips the rank check for squadron vehicles.
  if (vehicle.kind !== 'squadron' && (eras.get(`${vehicle.type}_${vehicle.country}`) ?? 0) < vehicle.rank) return VehicleStatus.LOCKED;
  const previous = vehicle.requires === undefined ? 'owned' : statusOfName(vehicle.requires);
  if ((rpByVehicle.get(vehicle.name) ?? 0) >= vehicle.researchPoints) return previous === 'owned' ? VehicleStatus.CAN_BUY : VehicleStatus.RESEARCHED;
  const previousResearched = previous === 'owned' || previous === VehicleStatus.CAN_BUY || previous === VehicleStatus.RESEARCHED;
  return previousResearched ? VehicleStatus.CAN_RESEARCH : VehicleStatus.LOCKED;
}

export function isResearched(vehicle: TreeVehicle, profile: BlkBlock): boolean {
  return researchPointsOf(profile, vehicle.name) >= vehicle.researchPoints;
}
