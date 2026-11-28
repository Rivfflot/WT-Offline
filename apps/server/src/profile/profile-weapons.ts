/**
 * Weapon presets the player has, in the profile:
 *
 *   weapons{
 *     p-26a_34_m2_P-26A_1934_default{ count:i64=1 }
 *     p-26a_34_m2_P-26A_1934_2x100lbs{ wpSpent:i=450 count:i64=30 }
 *   }
 *
 * One block per preset, named <vehicle>_<preset> (aces.exe 0x15562f0 shop_is_weapon_purchased
 * builds the same key; presets named custom... share <vehicle>_custom_presets). The client reads
 * a block's params strictly in this order and stops at the first that does not match
 * (0x942040, log "WEAPONS: Not all params was read"), so a record is always rewritten whole:
 *   wpSpent:i goldSpent:i lastWpCost:i lastGoldCost:i count:i64
 * count is what shop_is_weapon_purchased returns: the pieces the player has; no block means 0.
 */
import { ensureBlock, findBlock, type BlkBlock, type BlkParam } from '@wto/blk';

const WEAPONS = 'weapons';

export interface WeaponRecord {
  readonly silverLionsSpent: number;
  readonly goldenEaglesSpent: number;
  readonly count: number;
}

export function weaponRecord(profile: BlkBlock, vehicle: string, weapon: string): WeaponRecord | undefined {
  const block = findBlock(profile, WEAPONS);
  const record = block && findBlock(block, recordName(vehicle, weapon));
  if (!record) return undefined;
  return { silverLionsSpent: intOf(record, 'wpSpent'), goldenEaglesSpent: intOf(record, 'goldSpent'), count: intOf(record, 'count') };
}

export function writeWeaponRecord(profile: BlkBlock, vehicle: string, weapon: string, record: WeaponRecord): void {
  ensureBlock(ensureBlock(profile, WEAPONS), recordName(vehicle, weapon)).params = orderedParams(record);
}

function recordName(vehicle: string, weapon: string): string {
  return `${vehicle}_${weapon}`;
}

function orderedParams(record: WeaponRecord): BlkParam[] {
  const params: BlkParam[] = [];
  if (record.silverLionsSpent) params.push({ name: 'wpSpent', value: { type: 'int', value: record.silverLionsSpent } });
  if (record.goldenEaglesSpent) params.push({ name: 'goldSpent', value: { type: 'int', value: record.goldenEaglesSpent } });
  if (record.count) params.push({ name: 'count', value: { type: 'int64', value: BigInt(record.count) } });
  return params;
}

function intOf(block: BlkBlock, name: string): number {
  const value = block.params.find((param) => param.name === name)?.value;
  if (value?.type === 'int64') return Number(value.value);
  return value?.type === 'int' ? value.value : 0;
}
