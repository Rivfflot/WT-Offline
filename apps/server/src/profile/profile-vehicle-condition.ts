/**
 * A vehicle's damage in the profile: fields of its hangar entry (AircraftInfo::serialize,
 * aces.exe 2.61.0.37 0x940510):
 *
 *   hangar{ <vehicle>{ hp:r time:i64 lastGameMode:i } }
 *
 * hp is the vehicle's condition (1 = intact, the default; 0x9406a2); time is stored with it
 * (here: when hp was last set, server time, which the free repair counts from:
 * repair/repair-over-time.ts; the client does not read it for the repair timer); lastGameMode is the mode the damage was taken
 * in, 1 arcade / 2 historical / 3 simulation (default 1, 0x9415b1), which picks the repair
 * cost (getAircraftRepairCost 0x90e0b0 reads it at AircraftInfo+0xcc).
 */
import { findBlock, findParam, setParam, type BlkBlock } from '@wto/blk';
import { removeParam } from './blk-fields.ts';
import type { ServerTime } from './server-time.ts';

const HANGAR = 'hangar';

export interface VehicleCondition {
  readonly hp: number;
  /** 1 arcade, 2 historical, 3 simulation. */
  readonly lastGameMode: number;
}

export function vehicleCondition(profile: BlkBlock, vehicle: string): VehicleCondition | undefined {
  const entry = hangarEntry(profile, vehicle);
  if (!entry) return undefined;
  const hp = findParam(entry, 'hp')?.value;
  const mode = findParam(entry, 'lastGameMode')?.value;
  return {
    hp: hp?.type === 'real' ? Math.min(1, Math.max(0, hp.value)) : 1,
    lastGameMode: mode?.type === 'int' && mode.value >= 1 && mode.value <= 3 ? mode.value : 1,
  };
}

/** The damaged vehicles of the hangar. */
export function damagedVehicles(profile: BlkBlock): string[] {
  return (findBlock(profile, HANGAR)?.blocks ?? []).map((entry) => entry.name).filter((vehicle) => isDamaged(profile, vehicle));
}

/** When the vehicle's hp was last set; undefined when the entry has no time. */
export function damageTime(profile: BlkBlock, vehicle: string): ServerTime | undefined {
  const time = hangarEntry(profile, vehicle) && findParam(hangarEntry(profile, vehicle)!, 'time')?.value;
  return time?.type === 'int64' ? time.value : undefined;
}

export function isDamaged(profile: BlkBlock, vehicle: string): boolean {
  const condition = vehicleCondition(profile, vehicle);
  return condition !== undefined && condition.hp < 1;
}

export function setVehicleDamage(profile: BlkBlock, vehicle: string, hp: number, lastGameMode: number, time: ServerTime): void {
  const entry = hangarEntry(profile, vehicle);
  if (!entry) return;
  setParam(entry, 'hp', { type: 'real', value: hp });
  setParam(entry, 'time', { type: 'int64', value: time });
  setParam(entry, 'lastGameMode', { type: 'int', value: lastGameMode });
}

export function clearVehicleDamage(profile: BlkBlock, vehicle: string): void {
  const entry = hangarEntry(profile, vehicle);
  if (!entry) return;
  removeParam(entry, 'hp');
  removeParam(entry, 'time');
}

function hangarEntry(profile: BlkBlock, vehicle: string): BlkBlock | undefined {
  const hangar = findBlock(profile, HANGAR);
  return hangar && findBlock(hangar, vehicle);
}
