/**
 * Values read from the code at a located site: the target of a relative jump, call or
 * rip-relative operand, or an immediate or displacement such as a structure field offset.
 * A fixup can write a captured value into the bytes of an edit (fixups.ts), and the native
 * hook library receives resolved values the same way, so nothing that moves between game
 * builds has to be written down as a constant.
 *
 * Positions are counted from the site. A capture must lie inside the bytes the locate method
 * checked, so its meaning is fixed by the surrounding code.
 */
import { DefinitionError } from './errors.ts';
import { rejectUnknownKeys } from './json-fields.ts';
import type { PeImage } from './pe-image.ts';

/** rel32: a 32-bit displacement, captured as the RVA it points to. The others are read as is. */
export const CAPTURE_TYPES = ['rel32', 'u8', 'u16', 'u32', 'i8', 'i16', 'i32'] as const;
export type CaptureType = (typeof CAPTURE_TYPES)[number];

const SIZES: Readonly<Record<CaptureType, number>> = { rel32: 4, u8: 1, u16: 2, u32: 4, i8: 1, i16: 2, i32: 4 };
const KEYS = new Set(['offset', 'type', 'end']);

export interface CaptureSpec {
  readonly name: string;
  readonly offset: number;
  readonly type: CaptureType;
  /**
   * rel32 only: where the instruction holding the displacement ends, which is what the
   * displacement is relative to. Defaults to right after the displacement; an instruction with
   * an immediate after a rip-relative operand ends later.
   */
  readonly end: number;
}

export type Captures = ReadonlyMap<string, number>;

export function readCaptureSpecs(raw: unknown, checkedLength: number, where: string): CaptureSpec[] {
  if (raw === undefined) return [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new DefinitionError(`${where}: "captures" must be an object of named captures`);
  return Object.entries(raw as Record<string, unknown>).map(([name, value]) => readCaptureSpec(name, value, checkedLength, `${where} capture "${name}"`));
}

function readCaptureSpec(name: string, raw: unknown, checkedLength: number, where: string): CaptureSpec {
  if (!/^[a-z][a-z0-9_]*$/.test(name)) throw new DefinitionError(`${where}: names are lower case letters, digits and "_"`);
  if (!raw || typeof raw !== 'object') throw new DefinitionError(`${where} must be an object`);
  const spec = raw as Record<string, unknown>;
  rejectUnknownKeys(spec, KEYS, where);
  const type = spec.type as CaptureType;
  if (!CAPTURE_TYPES.includes(type)) throw new DefinitionError(`${where}: "type" must be one of ${CAPTURE_TYPES.join(', ')}`);
  const offset = integer(spec.offset, `${where} offset`);
  const size = SIZES[type];
  if (offset < 0 || offset + size > checkedLength) throw new DefinitionError(`${where}: bytes ${offset}..${offset + size} are outside the ${checkedLength} checked bytes`);
  if (spec.end !== undefined && type !== 'rel32') throw new DefinitionError(`${where}: "end" applies to rel32 only`);
  const end = spec.end === undefined ? offset + size : integer(spec.end, `${where} end`);
  if (end < offset + size) throw new DefinitionError(`${where}: the instruction cannot end before its displacement`);
  return { name, offset, type, end };
}

export function readCaptures(image: PeImage, site: number, specs: readonly CaptureSpec[]): Captures {
  return new Map(specs.map((spec) => [spec.name, readCapture(image, site, spec)]));
}

function readCapture(image: PeImage, site: number, spec: CaptureSpec): number {
  const bytes = image.read(site + spec.offset, SIZES[spec.type]);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  switch (spec.type) {
    case 'rel32': return site + spec.end + view.getInt32(0, true);
    case 'u8': return view.getUint8(0);
    case 'u16': return view.getUint16(0, true);
    case 'u32': return view.getUint32(0, true);
    case 'i8': return view.getInt8(0);
    case 'i16': return view.getInt16(0, true);
    case 'i32': return view.getInt32(0, true);
  }
}

function integer(value: unknown, where: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) throw new DefinitionError(`${where} must be an integer`);
  return value;
}
