/**
 * Trophy open counts and UserLog entries in the profile:
 * - `trophies{ <trophyId>{ count:i=<openCount> } }` (aces.exe 0x92d16b, 0x92d4df);
 * - `userlogs{ <16-hex-id>{ type:i=<EULT> time:i=<unixSec> roomId:i64=0 body{ ... } } }`
 *   (UserLog::serialize 0x95f160, entry fields 0x95ec30; EULT_OPEN_TROPHY = 30 at 0x1a5599b).
 */
import { ensureBlock, findBlock, findParam, setParam, type BlkBlock, type BlkParam } from '@wto/blk';

const TROPHIES = 'trophies';
const USERLOGS = 'userlogs';
const MAX_USERLOGS = 80;

export const EULT_OPEN_TROPHY = 30;
export const EULT_BUY_TROPHY = 20;

export function trophyOpenCount(profile: BlkBlock, trophyId: string): number {
  const trophies = findBlock(profile, TROPHIES);
  const entry = trophies && findBlock(trophies, trophyId);
  const param = entry && findParam(entry, 'count')?.value;
  return param?.type === 'int' ? param.value : 0;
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
  if (logs.blocks.length > MAX_USERLOGS) {
    logs.blocks.splice(0, logs.blocks.length - MAX_USERLOGS);
  }
  return idHex;
}
