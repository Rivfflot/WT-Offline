/** Typed reads of BLK parameters for dataset extraction; a missing or differently typed parameter reads as undefined. */
import { findBlock, findParam, type BlkBlock } from '@wto/blk';

export function stringField(block: BlkBlock | undefined, name: string): string | undefined {
  const value = block && findParam(block, name)?.value;
  return value?.type === 'string' ? value.value : undefined;
}

export function numberField(block: BlkBlock | undefined, name: string): number | undefined {
  const value = block && findParam(block, name)?.value;
  return value?.type === 'int' || value?.type === 'real' ? value.value : undefined;
}

export function boolField(block: BlkBlock | undefined, name: string): boolean | undefined {
  const value = block && findParam(block, name)?.value;
  return value?.type === 'bool' ? value.value : undefined;
}

/** Every string value of a repeated parameter, in order. */
export function stringList(block: BlkBlock | undefined, name: string): string[] {
  if (!block) return [];
  return block.params.flatMap((param) => param.name === name && param.value.type === 'string' ? [param.value.value] : []);
}

/** Every bool parameter of a block, by name. */
export function boolFields(block: BlkBlock | undefined): Record<string, boolean> {
  if (!block) return {};
  return Object.fromEntries(block.params.flatMap((param) => param.value.type === 'bool' ? [[param.name, param.value.value]] : []));
}

/** Follow a path of first-found sub-blocks. */
export function blockAt(block: BlkBlock | undefined, ...names: string[]): BlkBlock | undefined {
  let current = block;
  for (const name of names) current = current && findBlock(current, name);
  return current;
}
