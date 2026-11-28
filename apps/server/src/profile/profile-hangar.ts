/**
 * Owned vehicles in the profile, as in Gaijin's
 * config/default_user.blk: one empty sub-block per vehicle the player owns.
 *
 *   hangar{
 *     bf2c_1{
 *     }
 *   }
 */
import { ensureBlock, findBlock, type BlkBlock } from '@wto/blk';

const HANGAR = 'hangar';

export function ownsVehicle(profile: BlkBlock, vehicle: string): boolean {
  const hangar = findBlock(profile, HANGAR);
  return hangar !== undefined && findBlock(hangar, vehicle) !== undefined;
}

export function ownedVehicles(profile: BlkBlock): Set<string> {
  return new Set((findBlock(profile, HANGAR)?.blocks ?? []).map((owned) => owned.name));
}

/** Add the vehicle to the owned vehicles; nothing changes when the player owns it already. */
export function addOwnedVehicle(profile: BlkBlock, vehicle: string): void {
  const hangar = ensureBlock(profile, HANGAR);
  if (!hangar.blocks.some((owned) => owned.name === vehicle)) hangar.blocks.push({ name: vehicle, params: [], blocks: [] });
}
