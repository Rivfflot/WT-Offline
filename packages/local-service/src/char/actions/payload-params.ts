/** Read typed parameters from a char action's BLK payload or HTTP request headers. */
import { findParam, type BlkBlock } from '@wto/blk';
import type { CharActionContext } from '../char-action.ts';

export function stringParam(payload: BlkBlock, name: string): string | undefined {
  const param = findParam(payload, name)?.value;
  return param?.type === 'string' ? param.value : undefined;
}

export function intParam(payload: BlkBlock, name: string): number | undefined {
  const param = findParam(payload, name)?.value;
  return param?.type === 'int' ? param.value : undefined;
}

export function realParam(payload: BlkBlock, name: string): number | undefined {
  const param = findParam(payload, name)?.value;
  if (param?.type === 'real' || param?.type === 'int') {
    return Number.isFinite(param.value) ? param.value : undefined;
  }
  return undefined;
}

export function boolParam(payload: BlkBlock, name: string): boolean | undefined {
  const param = findParam(payload, name)?.value;
  return param?.type === 'bool' ? param.value : undefined;
}

export function headerOrPayloadString(context: CharActionContext, name: string): string | undefined {
  const fromPayload = context.payload ? stringParam(context.payload, name) : undefined;
  return fromPayload ?? context.headerParam(name);
}

export function headerOrPayloadInt(context: CharActionContext, name: string): number | undefined {
  if (context.payload) {
    const fromPayload = intParam(context.payload, name);
    if (fromPayload !== undefined) return fromPayload;
  }
  const hdr = context.headerParam(name)?.trim();
  if (hdr !== undefined && /^-?\d+$/.test(hdr)) {
    const parsed = Number(hdr);
    if (Number.isSafeInteger(parsed)) return parsed;
  }
  return undefined;
}

export function headerOrPayloadBool(context: CharActionContext, name: string): boolean | undefined {
  if (context.payload) {
    const fromBool = boolParam(context.payload, name);
    if (fromBool !== undefined) return fromBool;
    const fromStr = stringParam(context.payload, name);
    if (fromStr !== undefined) return parseTruthyFlag(fromStr);
  }
  const hdr = context.headerParam(name);
  return hdr !== undefined ? parseTruthyFlag(hdr) : undefined;
}

export function headerOrPayloadId(context: CharActionContext, name: string): string | undefined {
  if (context.payload) {
    const param = findParam(context.payload, name)?.value;
    if (param?.type === 'string' && param.value !== '') return param.value;
    if (param?.type === 'int64') return param.value.toString();
    if (param?.type === 'int') return String(param.value);
  }
  const hdr = context.headerParam(name);
  return hdr && hdr !== '' ? hdr : undefined;
}

function parseTruthyFlag(raw: string): boolean {
  const lower = raw.trim().toLowerCase();
  return lower === 'yes' || lower === 'true' || lower === 'on' || lower === '1';
}
