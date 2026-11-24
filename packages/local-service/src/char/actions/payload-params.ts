/** Typed reads of a char request's BLK parameters; a missing or differently typed parameter reads as undefined. */
import { findParam, type BlkBlock } from '@wto/blk';

export function stringParam(payload: BlkBlock, name: string): string | undefined {
  const value = findParam(payload, name)?.value;
  return value?.type === 'string' ? value.value : undefined;
}

export function intParam(payload: BlkBlock, name: string): number | undefined {
  const value = findParam(payload, name)?.value;
  return value?.type === 'int' ? value.value : undefined;
}

export function boolParam(payload: BlkBlock, name: string): boolean | undefined {
  const value = findParam(payload, name)?.value;
  return value?.type === 'bool' ? value.value : undefined;
}
