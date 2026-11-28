/**
 * Current research target, just-finished research vehicle, and banked excess RP per country
 * and vehicle type (implementation notes; `aces.exe` `0x930150`):
 *
 *   researchUnits{
 *     country_usa{
 *       currUnitTank:t="us_m2_medium"
 *       prevUnitTank:t=""
 *     }
 *   }
 *
 * Read by aces.exe 2.61.0.37 0x930150 for each country block: the parameter names are the
 * field name followed by the vehicle type from the table at 0x72b6d98 (Aircraft, Tank, Ship,
 * Helicopter, Boat, Human, Transport).
 * - currUnit: the vehicle being researched (shop_get_researchable_unit_name, 0x17a3f80); the
 *   status function shows a researchable vehicle as "in research" when it is this one.
 * - prevUnit: a vehicle whose research just finished; while it is set the stock scripts open
 *   the "choose the next research" window (shop_get_countries_list_with_autoset_units,
 *   0x17a45e0; scripts/researches/researchActions.nut checkNonApprovedResearches).
 * "" means none.
 */
import { ensureBlock, findBlock, findParam, setParam, type BlkBlock } from '@wto/blk';

const RESEARCH_UNITS = 'researchUnits';
const CURRENT = 'currUnit';
const FINISHED = 'prevUnit';
const EXCESS_EXP = 'exp';

export function researchTarget(profile: BlkBlock, country: string, vehicleType: string): string {
  return field(profile, country, `${CURRENT}${vehicleType}`);
}

export function setResearchTarget(profile: BlkBlock, country: string, vehicleType: string, vehicle: string): void {
  setField(profile, country, `${CURRENT}${vehicleType}`, vehicle);
}

export function finishedResearch(profile: BlkBlock, country: string, vehicleType: string): string {
  return field(profile, country, `${FINISHED}${vehicleType}`);
}

export function setFinishedResearch(profile: BlkBlock, country: string, vehicleType: string, vehicle: string): void {
  setField(profile, country, `${FINISHED}${vehicleType}`, vehicle);
}

export function branchExcessRp(profile: BlkBlock, country: string, vehicleType: string): number {
  const units = findBlock(profile, RESEARCH_UNITS);
  const block = units && findBlock(units, country);
  const value = block && findParam(block, `${EXCESS_EXP}${vehicleType}`)?.value;
  if (value?.type === 'int64') return Math.max(0, Number(value.value));
  return value?.type === 'int' ? Math.max(0, value.value) : 0;
}

export function setBranchExcessRp(profile: BlkBlock, country: string, vehicleType: string, amount: number): void {
  const clamped = Math.max(0, Math.trunc(amount));
  setParam(ensureBlock(ensureBlock(profile, RESEARCH_UNITS), country), `${EXCESS_EXP}${vehicleType}`, {
    type: 'int64',
    value: BigInt(clamped),
  });
}

function field(profile: BlkBlock, country: string, name: string): string {
  const units = findBlock(profile, RESEARCH_UNITS);
  const block = units && findBlock(units, country);
  const value = block && findParam(block, name)?.value;
  return value?.type === 'string' ? value.value : '';
}

function setField(profile: BlkBlock, country: string, name: string, vehicle: string): void {
  setParam(ensureBlock(ensureBlock(profile, RESEARCH_UNITS), country), name, { type: 'string', value: vehicle });
}
