/**
 * Trophy open counts and UserLog entries in the profile:
 * - `trophies{ <trophyId>{ count:i=<openCount> } }` (aces.exe 0x92d16b, 0x92d4df);
 * - `userlogs{ <16-hex-id>{ type:i=<EULT> time:i=<unixSec> roomId:i64=0 [disabled:b=yes] body{ ... } } }`
 *   (UserLog::serialize 0x95f160, entry fields 0x95ec30; EULT_OPEN_TROPHY = 30 at 0x1a5599b).
 */
import { ensureBlock, findBlock, setParam, type BlkBlock, type BlkParam } from '@wto/blk';
import { intField } from './blk-fields.ts';

const TROPHIES = 'trophies';
const USERLOGS = 'userlogs';

export const EULT_OPEN_TROPHY = 30;
export const EULT_BUY_TROPHY = 20;

export function trophyOpenCount(profile: BlkBlock, trophyId: string): number {
  const trophies = findBlock(profile, TROPHIES);
  return intField(trophies && findBlock(trophies, trophyId), 'count');
}

export function incrementTrophyOpenCount(profile: BlkBlock, trophyId: string, delta = 1): number {
  const entry = ensureBlock(ensureBlock(profile, TROPHIES), trophyId);
  const next = trophyOpenCount(profile, trophyId) + delta;
  setParam(entry, 'count', { type: 'int', value: next });
  return next;
}

export interface NewUserLogEntry {
  readonly type: number;
  readonly timeSec: number;
  readonly bodyParams: readonly BlkParam[];
  readonly bodyBlocks?: readonly BlkBlock[];
}

export function appendUserLog(profile: BlkBlock, entry: NewUserLogEntry): string {
  const logs = ensureBlock(profile, USERLOGS);
  const seq = logs.blocks.length + 1;
  const idHex = ((BigInt(entry.timeSec) * 1000n) + BigInt(seq)).toString(16).padStart(16, '0');
  logs.blocks.push({
    name: idHex,
    params: [
      { name: 'type', value: { type: 'int', value: entry.type } },
      { name: 'time', value: { type: 'int', value: entry.timeSec } },
      { name: 'roomId', value: { type: 'int64', value: 0n } },
    ],
    blocks: [{
      name: 'body',
      params: [...entry.bodyParams],
      blocks: [...(entry.bodyBlocks ?? [])],
    }],
  });
  return idHex;
}

/** Mark seen user logs as disabled (`cln_update` `haveToDisable:b=yes` -> `disabled:b=yes`, 0x95ed29/0x95ed66). */
export function disableUserLogs(profile: BlkBlock, ids: Iterable<string>): void {
  const logs = findBlock(profile, USERLOGS);
  if (!logs) return;
  const targets = new Set(ids);
  for (const entry of logs.blocks) {
    if (targets.has(entry.name)) setParam(entry, 'disabled', { type: 'bool', value: true });
  }
}

/** Keep only the newest `keep` user logs (tuning/limits.jsonc userLogsKept); run on every profile refresh. */
export function trimUserLogs(profile: BlkBlock, keep: number): void {
  const logs = findBlock(profile, USERLOGS);
  if (logs && logs.blocks.length > keep) logs.blocks.splice(0, logs.blocks.length - keep);
}
