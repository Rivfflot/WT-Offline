/**
 * Per-vehicle fields of owned vehicles: hangar{ <vehicle>{ ... } },
 * read by name by AircraftInfo::serialize (aces.exe 0x940510). Only the fields the local
 * service maintains are handled here:
 *   investMode:t           the modification being researched (empty = none)
 *   tierNumber:i           the highest open modification tier (script is_tier_available)
 *   spareAircraftsCount:i  spares the player has for this vehicle
 */
import { findBlock, findParam, setParam, type BlkBlock } from '@wto/blk';

const HANGAR = 'hangar';
const RESEARCH_TARGET = 'investMode';
const OPEN_TIER = 'tierNumber';
const SPARES = 'spareAircraftsCount';

export function moduleResearchTarget(profile: BlkBlock, vehicle: string): string {
  const value = fieldOf(profile, vehicle, RESEARCH_TARGET);
  return value?.type === 'string' ? value.value : '';
}

export function setModuleResearchTarget(profile: BlkBlock, vehicle: string, modification: string): void {
  const entry = vehicleEntry(profile, vehicle);
  if (entry) setParam(entry, RESEARCH_TARGET, { type: 'string', value: modification });
}

export function setOpenTier(profile: BlkBlock, vehicle: string, tier: number): void {
  const entry = vehicleEntry(profile, vehicle);
  if (entry) setParam(entry, OPEN_TIER, { type: 'int', value: tier });
}

export function spareCount(profile: BlkBlock, vehicle: string): number {
  const value = fieldOf(profile, vehicle, SPARES);
  return value?.type === 'int' ? value.value : 0;
}

export function setSpareCount(profile: BlkBlock, vehicle: string, count: number): void {
  const entry = vehicleEntry(profile, vehicle);
  if (entry) setParam(entry, SPARES, { type: 'int', value: count });
}

function fieldOf(profile: BlkBlock, vehicle: string, name: string) {
  const entry = vehicleEntry(profile, vehicle);
  return entry && findParam(entry, name)?.value;
}

function vehicleEntry(profile: BlkBlock, vehicle: string): BlkBlock | undefined {
  const hangar = findBlock(profile, HANGAR);
  return hangar && findBlock(hangar, vehicle);
}
