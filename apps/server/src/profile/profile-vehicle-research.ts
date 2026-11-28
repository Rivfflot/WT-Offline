/**
 * The research state of the vehicles the player does not own.
 *
 *   unitResearch{
 *     us_m2_medium{
 *       unitStatus:i=2
 *       exp:i64=1200
 *     }
 *   }
 *
 * Read by aces.exe 2.61.0.37 0x937a50 (block) and 0x943990 (each entry): unitStatus (default
 * 1, locked) is what the status function shop_unit_research_status returns for a vehicle the
 * player does not own (0xebf7a0); exp is the vehicle's research points (shop_get_unit_exp,
 * 0x17a3980). A vehicle without an entry is locked and has no research points. Other
 * parameters of an entry (attempts, wpSpent, goldSpent, hasScheme) are left as they are.
 */
import { ensureBlock, findBlock, findParam, setParam, type BlkBlock } from '@wto/blk';

const UNIT_RESEARCH = 'unitResearch';
const STATUS = 'unitStatus';
const RESEARCH_POINTS = 'exp';

export function researchPointsOf(profile: BlkBlock, vehicle: string): number {
  const entry = entryOf(profile, vehicle);
  const value = entry && findParam(entry, RESEARCH_POINTS)?.value;
  if (value?.type === 'int64') return Number(value.value);
  return value?.type === 'int' ? value.value : 0;
}

export function setResearchPoints(profile: BlkBlock, vehicle: string, amount: number): void {
  setParam(ensureEntry(profile, vehicle), RESEARCH_POINTS, { type: 'int64', value: BigInt(amount) });
}

/** Record the vehicle's status; the entry keeps its research points. */
export function setVehicleStatus(profile: BlkBlock, vehicle: string, status: number): void {
  setParam(ensureEntry(profile, vehicle), STATUS, { type: 'int', value: status });
}

/** Drop the vehicle's entry: it is owned, or locked with no research points. */
export function removeVehicleResearch(profile: BlkBlock, vehicle: string): void {
  const block = findBlock(profile, UNIT_RESEARCH);
  if (block) block.blocks = block.blocks.filter((entry) => entry.name !== vehicle);
}

function entryOf(profile: BlkBlock, vehicle: string): BlkBlock | undefined {
  const block = findBlock(profile, UNIT_RESEARCH);
  return block && findBlock(block, vehicle);
}

function ensureEntry(profile: BlkBlock, vehicle: string): BlkBlock {
  return ensureBlock(ensureBlock(profile, UNIT_RESEARCH), vehicle);
}
