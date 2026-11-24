/**
 * Modification research in the profile:
 *
 *   modsResearch{ us_m22_locust_new_tank_tracks{ unitStatus:i=2 exp:i64=120 } }
 *
 * One block per modification of an owned vehicle that is not bought yet, named
 * <vehicle>_<modification>; each block has the layout of a unitResearch entry (the client reads
 * both with aces.exe 0x943990): unitStatus is the status the server works out,
 * exp the research points already put into it.
 */
import { ensureBlock, findBlock, findParam, setParam, type BlkBlock } from '@wto/blk';
import { recordName } from './profile-modifications.ts';

const MODS_RESEARCH = 'modsResearch';
const STATUS = 'unitStatus';
const RESEARCH_POINTS = 'exp';

export function moduleResearchPoints(profile: BlkBlock, vehicle: string, modification: string): number {
  const entry = entryOf(profile, vehicle, modification);
  const value = entry && findParam(entry, RESEARCH_POINTS)?.value;
  if (value?.type === 'int64') return Number(value.value);
  return value?.type === 'int' ? value.value : 0;
}

export function setModuleResearchPoints(profile: BlkBlock, vehicle: string, modification: string, amount: number): void {
  setParam(ensureEntry(profile, vehicle, modification), RESEARCH_POINTS, { type: 'int64', value: BigInt(amount) });
}

export function setModuleStatus(profile: BlkBlock, vehicle: string, modification: string, status: number): void {
  setParam(ensureEntry(profile, vehicle, modification), STATUS, { type: 'int', value: status });
}

export function removeModuleResearch(profile: BlkBlock, vehicle: string, modification: string): void {
  const block = findBlock(profile, MODS_RESEARCH);
  const name = recordName(vehicle, modification);
  if (block) block.blocks = block.blocks.filter((entry) => entry.name !== name);
}

function entryOf(profile: BlkBlock, vehicle: string, modification: string): BlkBlock | undefined {
  const block = findBlock(profile, MODS_RESEARCH);
  return block && findBlock(block, recordName(vehicle, modification));
}

function ensureEntry(profile: BlkBlock, vehicle: string, modification: string): BlkBlock {
  return ensureBlock(ensureBlock(profile, MODS_RESEARCH), recordName(vehicle, modification));
}
