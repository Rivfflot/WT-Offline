/**
 * Crews in the profile, as in Gaijin's config/default_user.blk:
 *
 *   crews{
 *     c0{
 *       country:t="country_usa"
 *       aircrafts{ trained:t="bf2c_1"  trained:t="p-26a_34_m2"  current:t="bf2c_1" }
 *     }
 *   }
 *
 * "trained" lists the vehicles the crew is trained for (repeated), "current" is the vehicle
 * in its slot.
 */
import { ensureBlock, setParam, type BlkBlock } from '@wto/blk';

const CREWS = 'crews';
const VEHICLES = 'aircrafts';
const TRAINED = 'trained';
const CURRENT = 'current';

export function crewOf(profile: BlkBlock, crewId: number): BlkBlock | undefined {
  return profile.blocks.find((block) => block.name === CREWS)?.blocks.find((crew) => crew.name === `c${crewId}`);
}

/** Train the crew for the vehicle (if it is not yet) and put the vehicle in its slot. */
export function putVehicleInCrew(crew: BlkBlock, vehicle: string): void {
  const vehicles = ensureBlock(crew, VEHICLES);
  const trained = vehicles.params.some((param) => param.name === TRAINED && param.value.type === 'string' && param.value.value === vehicle);
  if (!trained) vehicles.params.push({ name: TRAINED, value: { type: 'string', value: vehicle } });
  setParam(vehicles, CURRENT, { type: 'string', value: vehicle });
}
