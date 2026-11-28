/**
 * Free repair over time: a damaged vehicle that is not repaired for silver lions becomes intact
 * again after its full repair time (the stat card's "full repair time", repair-rules.ts
 * fullRepairHours), part by part: the hangar shows (1 - hp) x the full time as what is left
 * (shop_time_until_repair, aces.exe 2.61.0.37 0x17a5040).
 *
 * The client never raises hp itself, so the local service does it whenever it hands out or
 * changes a profile: hp grows by the hours since it was last set / the full repair time (with the
 * crew the vehicle has now), and the damage is cleared once hp reaches 1. The pace following the
 * current crew and the linear growth are inferred from the client's timer formula; whether a
 * vehicle keeps repairing while it is in a battle was not looked into (it does here).
 */
import type { BlkBlock } from '@wto/blk';
import {
  clearVehicleDamage,
  damagedVehicles,
  damageTime,
  setVehicleDamage,
  vehicleCondition,
} from '../profile/profile-vehicle-condition.ts';
import { TICKS_PER_HOUR, type ServerTime } from '../profile/server-time.ts';
import type { RepairRules } from './repair-rules.ts';

export function repairVehiclesOverTime(profile: BlkBlock, rules: RepairRules, now: ServerTime): void {
  for (const vehicle of damagedVehicles(profile)) {
    const condition = vehicleCondition(profile, vehicle)!;
    const since = damageTime(profile, vehicle);
    const fullHours = rules.fullRepairHours(profile, vehicle);
    if (fullHours <= 0) {
      clearVehicleDamage(profile, vehicle);
      continue;
    }
    if (since === undefined || since > now) {
      setVehicleDamage(profile, vehicle, condition.hp, condition.lastGameMode, now);
      continue;
    }
    const hours = Number(now - since) / Number(TICKS_PER_HOUR);
    const hp = condition.hp + hours / fullHours;
    if (hp >= 1) clearVehicleDamage(profile, vehicle);
    else if (hp > condition.hp) setVehicleDamage(profile, vehicle, hp, condition.lastGameMode, now);
  }
}
