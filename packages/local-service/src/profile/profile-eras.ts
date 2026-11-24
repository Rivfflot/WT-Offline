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
 *
 * The tech-tree branch names of config/shop.blk map to these types as the stock scripts pair
 * them (scripts/unit/unitTypesList.nut armyId).
 */
import { ensureBlock, findBlock, findParam, setParam, type BlkBlock } from '@wto/blk';

const ERAS = 'eras';

const ERA_TYPE_OF_BRANCH: Readonly<Record<string, string>> = {
  aviation: 'Aircraft',
  army: 'Tank',
  ships: 'Ship',
  helicopters: 'Helicopter',
  boats: 'Boat',
};

/** The rank open for research in a country's branch; 0 when none is. */
export function openRank(profile: BlkBlock, country: string, branch: string): number {
  const eras = findBlock(profile, ERAS);
  const value = eras && findParam(eras, eraName(country, branch))?.value;
  return value?.type === 'int' ? value.value : 0;
}

/** Open the branch up to the rank; a higher rank already open stays open. */
export function openRanksUpTo(profile: BlkBlock, country: string, branch: string, rank: number): void {
  if (openRank(profile, country, branch) >= rank) return;
  setParam(ensureBlock(profile, ERAS), eraName(country, branch), { type: 'int', value: rank });
}

function eraName(country: string, branch: string): string {
  const type = ERA_TYPE_OF_BRANCH[branch];
  if (!type) throw new Error(`unknown tech-tree branch: ${branch}`);
  return `${type}_${country}`;
}
