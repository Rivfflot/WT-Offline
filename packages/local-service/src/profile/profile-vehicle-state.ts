/**
 * Per-vehicle fields of owned vehicles under `hangar{ <vehicle>{ ... } }`, read by name in
 * `AircraftInfo::serialize` (`aces.exe` `0x940510`):
 *   investMode:t           the modification currently selected for research (`+0x100`)
 *   investModePrev:t       the modification whose research just finished (`+0x108`)
 *   tierNumber:i           the highest open modification tier
 *   spareAircraftsCount:i  vehicle-specific backups owned
 *   excessExp:i64          banked modification overflow RP (`+0x70`)
 */
import { findBlock, findParam, setParam, type BlkBlock } from '@wto/blk';

const HANGAR = 'hangar';
const RESEARCH_TARGET = 'investMode';
const FINISHED_TARGET = 'investModePrev';
const OPEN_TIER = 'tierNumber';
const SPARES = 'spareAircraftsCount';
const EXCESS_EXP = 'excessExp';

export function moduleResearchTarget(profile: BlkBlock, vehicle: string): string {
  const value = fieldOf(profile, vehicle, RESEARCH_TARGET);
  return value?.type === 'string' ? value.value : '';
}

export function setModuleResearchTarget(profile: BlkBlock, vehicle: string, modification: string): void {
  const entry = vehicleEntry(profile, vehicle);
  if (entry) setParam(entry, RESEARCH_TARGET, { type: 'string', value: modification });
}

export function finishedModuleResearch(profile: BlkBlock, vehicle: string): string {
  const value = fieldOf(profile, vehicle, FINISHED_TARGET);
  return value?.type === 'string' ? value.value : '';
}

export function setFinishedModuleResearch(profile: BlkBlock, vehicle: string, modification: string): void {
  const entry = vehicleEntry(profile, vehicle);
  if (entry) setParam(entry, FINISHED_TARGET, { type: 'string', value: modification });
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

export function vehicleExcessRp(profile: BlkBlock, vehicle: string): number {
  const value = fieldOf(profile, vehicle, EXCESS_EXP);
  if (value?.type === 'int64') return Math.max(0, Number(value.value));
  return value?.type === 'int' ? Math.max(0, value.value) : 0;
}

export function setVehicleExcessRp(profile: BlkBlock, vehicle: string, amount: number): void {
  const entry = vehicleEntry(profile, vehicle);
  if (entry) setParam(entry, EXCESS_EXP, { type: 'int64', value: BigInt(Math.max(0, Math.trunc(amount))) });
}

function fieldOf(profile: BlkBlock, vehicle: string, name: string) {
  const entry = vehicleEntry(profile, vehicle);
  return entry && findParam(entry, name)?.value;
}

function vehicleEntry(profile: BlkBlock, vehicle: string): BlkBlock | undefined {
  const hangar = findBlock(profile, HANGAR);
  return hangar && findBlock(hangar, vehicle);
}
