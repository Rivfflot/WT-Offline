/**
 * Filling the holes ("??") in the bytes an edit writes. A fixup computes the value from a capture
 * at the site, so an edit that jumps to existing code names that code (for example the target
 * of the conditional jump it replaces) instead of storing a distance that changes between builds.
 *
 * Every hole must be filled by exactly one fixup, and a fixup may only write into holes, so the
 * fixed bytes of an edit are exactly what the definition stores.
 */
import type { BytePattern } from './byte-pattern.ts';
import type { Captures } from './captures.ts';
import { DefinitionError } from './errors.ts';
import { asObject, rejectUnknownKeys, requiredString } from './json-fields.ts';

/** rel32: the displacement from the end of the written instruction to the captured RVA. */
export const FIXUP_TYPES = ['rel32'] as const;
export type FixupType = (typeof FIXUP_TYPES)[number];

const KEYS = new Set(['at', 'type', 'target', 'end']);
const REL32_SIZE = 4;

export interface FixupSpec {
  /** Position of the hole in the written bytes. */
  readonly at: number;
  readonly type: FixupType;
  /** Name of the capture whose value is written. */
  readonly target: string;
  /** Where the written instruction ends; defaults to right after the displacement. */
  readonly end: number;
}

export function readFixupSpecs(raw: unknown, payload: BytePattern, captureNames: ReadonlySet<string>, where: string): FixupSpec[] {
  const list = raw === undefined ? [] : raw;
  if (!Array.isArray(list)) throw new DefinitionError(`${where}: "fixups" must be a list`);
  const fixups = list.map((item, index) => readFixupSpec(item, captureNames, `${where} fixups[${index}]`));
  requireHolesFilledOnce(payload, fixups, where);
  return fixups;
}

function readFixupSpec(raw: unknown, captureNames: ReadonlySet<string>, where: string): FixupSpec {
  const spec = asObject(raw, where);
  rejectUnknownKeys(spec, KEYS, where);
  if (!FIXUP_TYPES.includes(spec.type as FixupType)) throw new DefinitionError(`${where}: "type" must be one of ${FIXUP_TYPES.join(', ')}`);
  const target = requiredString(spec.target, `${where} target`);
  if (!captureNames.has(target)) throw new DefinitionError(`${where}: no capture named "${target}" in this variant`);
  if (typeof spec.at !== 'number' || !Number.isInteger(spec.at)) throw new DefinitionError(`${where}: "at" must be an integer`);
  const end = spec.end ?? spec.at + REL32_SIZE;
  if (typeof end !== 'number' || !Number.isInteger(end) || end < spec.at + REL32_SIZE) throw new DefinitionError(`${where}: "end" must be an integer after the displacement`);
  return { at: spec.at, type: spec.type as FixupType, target, end };
}

function requireHolesFilledOnce(payload: BytePattern, fixups: readonly FixupSpec[], where: string): void {
  const filled = payload.fixed.map(() => 0);
  for (const fixup of fixups) {
    for (let index = fixup.at; index < fixup.at + REL32_SIZE; index++) {
      if (index >= filled.length || payload.fixed[index]) throw new DefinitionError(`${where}: a fixup at ${fixup.at} writes over fixed bytes or past the end`);
      filled[index]! += 1;
    }
  }
  const wrong = filled.findIndex((count, index) => !payload.fixed[index] && count !== 1);
  if (wrong >= 0) throw new DefinitionError(`${where}: byte ${wrong} of "bytes" is a hole that no fixup fills`);
}

/** The bytes to write at `rva`, with every hole filled from `captures`. */
export function resolvePayload(payload: BytePattern, fixups: readonly FixupSpec[], rva: number, captures: Captures): Uint8Array {
  const bytes = Uint8Array.from(payload.bytes);
  const view = new DataView(bytes.buffer);
  for (const fixup of fixups) {
    const target = captures.get(fixup.target)!;
    const displacement = target - (rva + fixup.end);
    if (displacement < -0x8000_0000 || displacement > 0x7fff_ffff) throw new DefinitionError(`fixup at ${fixup.at}: target 0x${target.toString(16)} is out of rel32 range`);
    view.setInt32(fixup.at, displacement, true);
  }
  return bytes;
}
