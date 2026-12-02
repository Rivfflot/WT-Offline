/**
 * Structured, type-preserving incremental patches for BLK documents (`*.blk.patch.jsonc`).
 *
 * Allows multiple mods to add vehicles to config/shop.blk, adjust prices/BR in config/wpcost.blk,
 * tweak weapon/FM parameters, or clone an existing vehicle block and customize it without
 * shipping whole stock files.
 */
import {
  appendParam,
  cloneBlock,
  emptyBlock,
  ensureBlock,
  findParam,
  setParam,
  type BlkBlock,
  type BlkValue,
  type BlkValueType,
} from '@wto/blk';
import { parseJsonc } from '@wto/jsonc';

export interface BlkPathStep {
  readonly name: string;
  /** Zero-based occurrence index when multiple sibling blocks share the same name (e.g. `range[2]`). */
  readonly index?: number;
}

export type BlkPatchValueInput =
  | string
  | number
  | boolean
  | { readonly type: BlkValueType; readonly value: unknown };

export interface BlkBlockBlueprint {
  readonly name?: string;
  readonly params?: ReadonlyArray<{ readonly name: string; readonly value: BlkPatchValueInput }>;
  readonly blocks?: readonly BlkBlockBlueprint[];
}

export type BlkPatchOp =
  | {
      readonly op: 'setParam';
      readonly path: readonly string[];
      readonly name: string;
      readonly value: BlkPatchValueInput;
      readonly createBlocks?: boolean;
    }
  | {
      readonly op: 'addParam';
      readonly path: readonly string[];
      readonly name: string;
      readonly value: BlkPatchValueInput;
      readonly createBlocks?: boolean;
    }
  | {
      readonly op: 'removeParam';
      readonly path: readonly string[];
      readonly name: string;
      readonly value?: string | number | boolean;
    }
  | {
      readonly op: 'upsertBlock';
      readonly path: readonly string[];
      readonly block?: BlkBlockBlueprint;
    }
  | {
      readonly op: 'addBlock';
      readonly path: readonly string[];
      readonly name: string;
      readonly block?: BlkBlockBlueprint;
      readonly before?: string;
      readonly after?: string;
      readonly createBlocks?: boolean;
    }
  | {
      readonly op: 'removeBlock';
      readonly path: readonly string[];
    }
  | {
      readonly op: 'cloneBlock';
      readonly from: readonly string[];
      readonly toParent: readonly string[];
      readonly newName: string;
      readonly replaceExisting?: boolean;
      readonly before?: string;
      readonly after?: string;
      readonly ops?: readonly BlkPatchOp[];
    };

export interface BlkPatchDocument {
  readonly ops: readonly BlkPatchOp[];
}

export class BlkPatchError extends Error {
  override name = 'BlkPatchError';
}

export function parseBlkPatchDocument(text: string, where = 'blk patch'): BlkPatchDocument {
  let raw: unknown;
  try {
    raw = parseJsonc(text);
  } catch (error) {
    throw new BlkPatchError(`${where}: cannot parse JSONC: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new BlkPatchError(`${where}: root must be an object with an "ops" array`);
  }
  const opsRaw = (raw as Record<string, unknown>).ops;
  if (!Array.isArray(opsRaw)) {
    throw new BlkPatchError(`${where}: missing "ops" array`);
  }
  return { ops: opsRaw.map((item, idx) => validateOp(item, `${where}.ops[${idx}]`)) };
}

export function applyBlkPatch(root: BlkBlock, patch: BlkPatchDocument, where = 'blk patch'): void {
  for (let i = 0; i < patch.ops.length; i += 1) {
    applyOp(root, patch.ops[i]!, `${where}.ops[${i}]`);
  }
}

function applyOp(root: BlkBlock, op: BlkPatchOp, where: string): void {
  switch (op.op) {
    case 'setParam': {
      const target = resolveBlock(root, op.path, op.createBlocks ?? false, where);
      const existing = findParam(target, op.name);
      const value = toBlkValue(op.value, existing?.value.type, where);
      setParam(target, op.name, value);
      return;
    }
    case 'addParam': {
      const target = resolveBlock(root, op.path, op.createBlocks ?? false, where);
      const existing = findParam(target, op.name);
      const value = toBlkValue(op.value, existing?.value.type, where);
      appendParam(target, op.name, value);
      return;
    }
    case 'removeParam': {
      const target = tryResolveBlock(root, op.path);
      if (!target) return;
      target.params = target.params.filter((param) => {
        if (param.name !== op.name) return true;
        if (op.value === undefined) return false;
        return !paramValueMatchesPrimitive(param.value, op.value);
      });
      return;
    }
    case 'upsertBlock': {
      const target = resolveBlock(root, op.path, true, where);
      if (op.block) mergeBlockBlueprint(target, op.block, where);
      return;
    }
    case 'addBlock': {
      const parent = resolveBlock(root, op.path, op.createBlocks ?? false, where);
      const created = emptyBlock(op.name);
      if (op.block) mergeBlockBlueprint(created, op.block, where);
      insertBlockPositioned(parent, created, op.before, op.after);
      return;
    }
    case 'removeBlock': {
      if (op.path.length === 0) throw new BlkPatchError(`${where}: cannot remove root block`);
      const parent = tryResolveBlock(root, op.path.slice(0, -1));
      if (!parent) return;
      const step = parsePathStep(op.path[op.path.length - 1]!, where);
      const index = findChildBlockIndex(parent, step);
      if (index >= 0) parent.blocks.splice(index, 1);
      return;
    }
    case 'cloneBlock': {
      const source = resolveBlock(root, op.from, false, `${where}.from`);
      const parent = resolveBlock(root, op.toParent, true, `${where}.toParent`);
      const cloned = cloneBlock(source, op.newName);
      if (op.ops) {
        for (let i = 0; i < op.ops.length; i += 1) {
          applyOp(cloned, op.ops[i]!, `${where}.ops[${i}]`);
        }
      }
      if (op.replaceExisting) {
        const existingIdx = parent.blocks.findIndex((child) => child.name === op.newName);
        if (existingIdx >= 0) {
          parent.blocks[existingIdx] = cloned;
          return;
        }
      }
      insertBlockPositioned(parent, cloned, op.before, op.after);
      return;
    }
  }
}

function insertBlockPositioned(parent: BlkBlock, block: BlkBlock, before?: string, after?: string): void {
  if (before !== undefined) {
    const idx = parent.blocks.findIndex((child) => child.name === before);
    if (idx >= 0) {
      parent.blocks.splice(idx, 0, block);
      return;
    }
  }
  if (after !== undefined) {
    const idx = parent.blocks.findIndex((child) => child.name === after);
    if (idx >= 0) {
      parent.blocks.splice(idx + 1, 0, block);
      return;
    }
  }
  parent.blocks.push(block);
}

function mergeBlockBlueprint(target: BlkBlock, blueprint: BlkBlockBlueprint, where: string): void {
  if (blueprint.params) {
    for (const [idx, param] of blueprint.params.entries()) {
      const existing = findParam(target, param.name);
      const value = toBlkValue(param.value, existing?.value.type, `${where}.params[${idx}]`);
      appendParam(target, param.name, value);
    }
  }
  if (blueprint.blocks) {
    for (const [idx, childBlueprint] of blueprint.blocks.entries()) {
      const name = childBlueprint.name;
      if (!name) throw new BlkPatchError(`${where}.blocks[${idx}]: child block must have a "name"`);
      const child = emptyBlock(name);
      mergeBlockBlueprint(child, childBlueprint, `${where}.blocks[${idx}]`);
      target.blocks.push(child);
    }
  }
}

function resolveBlock(root: BlkBlock, path: readonly string[], createMissing: boolean, where: string): BlkBlock {
  let current = root;
  for (const rawStep of path) {
    const step = parsePathStep(rawStep, where);
    const idx = findChildBlockIndex(current, step);
    if (idx >= 0) {
      current = current.blocks[idx]!;
    } else if (createMissing && step.index === undefined) {
      current = ensureBlock(current, step.name);
    } else {
      throw new BlkPatchError(`${where}: block "${rawStep}" not found along path [${path.join(' / ')}]`);
    }
  }
  return current;
}

function tryResolveBlock(root: BlkBlock, path: readonly string[]): BlkBlock | undefined {
  let current = root;
  for (const rawStep of path) {
    const step = parsePathStep(rawStep, 'path');
    const idx = findChildBlockIndex(current, step);
    if (idx < 0) return undefined;
    current = current.blocks[idx]!;
  }
  return current;
}

function parsePathStep(raw: string, where: string): BlkPathStep {
  const match = /^(.+)\[(\d+)\]$/.exec(raw);
  if (!match) {
    if (!raw) throw new BlkPatchError(`${where}: empty path segment`);
    return { name: raw };
  }
  return { name: match[1]!, index: Number(match[2]!) };
}

function findChildBlockIndex(parent: BlkBlock, step: BlkPathStep): number {
  const wanted = step.index ?? 0;
  let seen = 0;
  for (let i = 0; i < parent.blocks.length; i += 1) {
    if (parent.blocks[i]!.name !== step.name) continue;
    if (seen === wanted) return i;
    seen += 1;
  }
  return -1;
}

function toBlkValue(input: BlkPatchValueInput, inferredType: BlkValueType | undefined, where: string): BlkValue {
  if (typeof input === 'string') return { type: 'string', value: input };
  if (typeof input === 'boolean') return { type: 'bool', value: input };
  if (typeof input === 'number') {
    if (inferredType === 'real') return { type: 'real', value: input };
    if (inferredType === 'int') return { type: 'int', value: input | 0 };
    if (inferredType === 'int64') return { type: 'int64', value: BigInt(Math.trunc(input)) };
    return Number.isInteger(input) ? { type: 'int', value: input | 0 } : { type: 'real', value: input };
  }
  if (!input || typeof input !== 'object') {
    throw new BlkPatchError(`${where}: invalid BLK value`);
  }
  const { type, value } = input;
  switch (type) {
    case 'string':
      if (typeof value !== 'string') throw new BlkPatchError(`${where}: string value expected`);
      return { type: 'string', value };
    case 'bool':
      if (typeof value !== 'boolean') throw new BlkPatchError(`${where}: bool value expected`);
      return { type: 'bool', value };
    case 'int':
      if (typeof value !== 'number' || !Number.isInteger(value)) throw new BlkPatchError(`${where}: int value expected`);
      return { type: 'int', value: value | 0 };
    case 'real':
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new BlkPatchError(`${where}: real value expected`);
      return { type: 'real', value };
    case 'int64':
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint') {
        return { type: 'int64', value: BigInt(value) };
      }
      throw new BlkPatchError(`${where}: int64 value expected`);
    case 'color':
      if (typeof value === 'number' && Number.isInteger(value)) return { type: 'color', value: value >>> 0 };
      if (Array.isArray(value) && value.length === 4 && value.every((n) => typeof n === 'number')) {
        const [r, g, b, a] = value as [number, number, number, number];
        return { type: 'color', value: (((a & 0xff) << 24) | ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff)) >>> 0 };
      }
      throw new BlkPatchError(`${where}: color expects integer or [r,g,b,a]`);
    case 'point2': return { type: 'point2', value: expectNumberTuple(value, 2, false, where) as [number, number] };
    case 'point3': return { type: 'point3', value: expectNumberTuple(value, 3, false, where) as [number, number, number] };
    case 'point4': return { type: 'point4', value: expectNumberTuple(value, 4, false, where) as [number, number, number, number] };
    case 'ipoint2': return { type: 'ipoint2', value: expectNumberTuple(value, 2, true, where) as [number, number] };
    case 'ipoint3': return { type: 'ipoint3', value: expectNumberTuple(value, 3, true, where) as [number, number, number] };
    case 'ipoint4': return { type: 'ipoint4', value: expectNumberTuple(value, 4, true, where) as [number, number, number, number] };
    case 'matrix': return { type: 'matrix', value: expectNumberTuple(value, 12, false, where) };
    default:
      throw new BlkPatchError(`${where}: unsupported BLK type "${String(type)}"`);
  }
}

function expectNumberTuple(raw: unknown, length: number, integerOnly: boolean, where: string): number[] {
  if (!Array.isArray(raw) || raw.length !== length) {
    throw new BlkPatchError(`${where}: expected array of ${length} numbers`);
  }
  return raw.map((item) => {
    if (typeof item !== 'number' || !Number.isFinite(item) || (integerOnly && !Number.isInteger(item))) {
      throw new BlkPatchError(`${where}: invalid numeric element in tuple`);
    }
    return integerOnly ? (item | 0) : item;
  });
}

function paramValueMatchesPrimitive(value: BlkValue, expected: string | number | boolean): boolean {
  if (typeof expected === 'string') return value.type === 'string' && value.value === expected;
  if (typeof expected === 'boolean') return value.type === 'bool' && value.value === expected;
  return (value.type === 'int' || value.type === 'real') && value.value === expected;
}

function validateOp(raw: unknown, where: string): BlkPatchOp {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new BlkPatchError(`${where}: operation must be an object`);
  }
  const obj = raw as Record<string, unknown>;
  const op = obj.op;
  switch (op) {
    case 'setParam':
    case 'addParam':
      return {
        op,
        path: expectStringArray(obj.path ?? [], `${where}.path`),
        name: expectNonEmptyString(obj.name, `${where}.name`),
        value: obj.value as BlkPatchValueInput,
        ...(typeof obj.createBlocks === 'boolean' ? { createBlocks: obj.createBlocks } : {}),
      };
    case 'removeParam':
      return {
        op,
        path: expectStringArray(obj.path ?? [], `${where}.path`),
        name: expectNonEmptyString(obj.name, `${where}.name`),
        ...(typeof obj.value === 'string' || typeof obj.value === 'number' || typeof obj.value === 'boolean'
          ? { value: obj.value }
          : {}),
      };
    case 'upsertBlock':
      return {
        op,
        path: expectStringArray(obj.path, `${where}.path`),
        ...(obj.block !== undefined ? { block: validateBlueprint(obj.block, `${where}.block`) } : {}),
      };
    case 'addBlock':
      return {
        op,
        path: expectStringArray(obj.path ?? [], `${where}.path`),
        name: expectNonEmptyString(obj.name, `${where}.name`),
        ...(obj.block !== undefined ? { block: validateBlueprint(obj.block, `${where}.block`) } : {}),
        ...(typeof obj.before === 'string' ? { before: obj.before } : {}),
        ...(typeof obj.after === 'string' ? { after: obj.after } : {}),
        ...(typeof obj.createBlocks === 'boolean' ? { createBlocks: obj.createBlocks } : {}),
      };
    case 'removeBlock':
      return {
        op,
        path: expectStringArray(obj.path, `${where}.path`),
      };
    case 'cloneBlock':
      return {
        op,
        from: expectStringArray(obj.from, `${where}.from`),
        toParent: expectStringArray(obj.toParent ?? [], `${where}.toParent`),
        newName: expectNonEmptyString(obj.newName, `${where}.newName`),
        ...(typeof obj.replaceExisting === 'boolean' ? { replaceExisting: obj.replaceExisting } : {}),
        ...(typeof obj.before === 'string' ? { before: obj.before } : {}),
        ...(typeof obj.after === 'string' ? { after: obj.after } : {}),
        ...(Array.isArray(obj.ops)
          ? { ops: obj.ops.map((nested, idx) => validateOp(nested, `${where}.ops[${idx}]`)) }
          : {}),
      };
    default:
      throw new BlkPatchError(`${where}: unsupported op "${String(op)}"`);
  }
}

function validateBlueprint(raw: unknown, where: string): BlkBlockBlueprint {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new BlkPatchError(`${where}: block blueprint must be an object`);
  }
  const obj = raw as Record<string, unknown>;
  const name = obj.name === undefined ? undefined : expectNonEmptyString(obj.name, `${where}.name`);
  const params = obj.params === undefined ? undefined : expectParamList(obj.params, `${where}.params`);
  const blocks = obj.blocks === undefined
    ? undefined
    : (Array.isArray(obj.blocks)
        ? obj.blocks.map((child, idx) => validateBlueprint(child, `${where}.blocks[${idx}]`))
        : (() => { throw new BlkPatchError(`${where}.blocks: must be an array`); })());
  return {
    ...(name !== undefined ? { name } : {}),
    ...(params !== undefined ? { params } : {}),
    ...(blocks !== undefined ? { blocks } : {}),
  };
}

function expectParamList(raw: unknown, where: string): Array<{ readonly name: string; readonly value: BlkPatchValueInput }> {
  if (!Array.isArray(raw)) throw new BlkPatchError(`${where}: must be an array`);
  return raw.map((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new BlkPatchError(`${where}[${idx}]: expected { name, value }`);
    }
    const entry = item as Record<string, unknown>;
    return {
      name: expectNonEmptyString(entry.name, `${where}[${idx}].name`),
      value: entry.value as BlkPatchValueInput,
    };
  });
}

function expectStringArray(raw: unknown, where: string): string[] {
  if (!Array.isArray(raw) || raw.some((item) => typeof item !== 'string' || item.length === 0)) {
    throw new BlkPatchError(`${where}: must be an array of non-empty strings`);
  }
  return raw as string[];
}

function expectNonEmptyString(raw: unknown, where: string): string {
  if (typeof raw !== 'string' || raw.length === 0) {
    throw new BlkPatchError(`${where}: must be a non-empty string`);
  }
  return raw;
}
