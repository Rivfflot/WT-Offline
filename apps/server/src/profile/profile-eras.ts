/**
 * The ranks open for research, per country and vehicle type.
 *
 *   eras{
 *     Aircraft_country_usa:i=1
 *     Tank_country_germany:i=1
 *   }
 *
 * Read and written by the client's profile serializer (aces.exe 2.61.0.37 0x919060, from
 * 0x921b86): for each vehicle type it builds the parameter name "<type>_<country>" from the
 * table at 0x72b6d58 (Aircraft, Tank, Ship, Helicopter, Boat, Human, Transport) and keeps an
 * integer, the highest rank open. The stock tech tree greys out and locks every rank above it
 * (gui.vromfs.bin scripts/shop/shop.nut, is_era_available).
 */
import { ensureBlock, findBlock, findParam, setParam, type BlkBlock } from '@wto/blk';

const ERAS = 'eras';

/** The highest rank open for research in a country for a vehicle type ("Tank", ...); 0 when none is. */
export function openRank(profile: BlkBlock, country: string, vehicleType: string): number {
  const eras = findBlock(profile, ERAS);
  const value = eras && findParam(eras, `${vehicleType}_${country}`)?.value;
  return value?.type === 'int' ? value.value : 0;
}

/** Open ranks up to this one; a higher rank already open stays open. Returns whether anything changed. */
export function openRanksUpTo(profile: BlkBlock, country: string, vehicleType: string, rank: number): boolean {
  if (openRank(profile, country, vehicleType) >= rank) return false;
  setParam(ensureBlock(profile, ERAS), `${vehicleType}_${country}`, { type: 'int', value: rank });
  return true;
}
