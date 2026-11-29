/**
 * Find code by the string it uses: the instructions that load the address of a zero-terminated
 * string with a rip-relative lea, or the functions containing them. Engine code names its
 * subsystems, script bindings, data fields and log messages with fixed English strings, so a
 * string the code refers to identifies that code across builds by name rather than by bytes.
 *
 *   { "method": "string_ref", "string": "kills", "target": "function" }
 *   { "method": "string_ref", "string": "kills",
 *     "pattern": "4c 0f bf 86 ?? ?? ?? ?? 4c 89 f1 48 8d 15 ?? ?? ?? ??", "lea_at": 11 }
 *
 * target "reference" (the default) returns each lea, whose 7 bytes may be captured; "function"
 * returns the start of each function containing one. With "pattern", the site is where the
 * pattern starts, the lea of the string must be at "lea_at" inside it, and captures may read any
 * byte of the pattern: this reads, say, the structure field that the code stores under that name.
 */
import { parseBytePattern, patternMatches, type BytePattern } from '../byte-pattern.ts';
import { DefinitionError } from '../errors.ts';
import type { PeImage } from '../pe-image.ts';

export const METHOD = 'string_ref';
export const KEYS: readonly string[] = ['string', 'section', 'target', 'pattern', 'lea_at'];
const DEFAULT_SECTION = '.rdata';
const LEA_SIZE = 7;
const TARGETS = ['reference', 'function'] as const;

interface StringRefSpec {
  readonly text: string;
  readonly section: string;
  readonly target: (typeof TARGETS)[number];
  readonly around?: { readonly pattern: BytePattern; readonly leaAt: number };
}

export function locateStringReference(image: PeImage, spec: Readonly<Record<string, unknown>>): number[] {
  const parsed = readSpec(spec);
  const references = stringAddresses(image, parsed.text, parsed.section).flatMap((address) => leaIndex(image).get(address) ?? []);
  if (parsed.around) return withPattern(image, references, parsed.around);
  if (parsed.target === 'reference') return references.sort((left, right) => left - right);
  const starts = references.map((rva) => {
    const range = image.functionContaining(rva);
    if (!range) throw new DefinitionError(`string_ref "${parsed.text}": the reference at 0x${rva.toString(16)} is in no known function`);
    return range.begin;
  });
  return [...new Set(starts)].sort((left, right) => left - right);
}

export function stringReferenceLength(spec: Readonly<Record<string, unknown>>): number {
  const parsed = readSpec(spec);
  if (parsed.around) return parsed.around.pattern.bytes.length;
  return parsed.target === 'reference' ? LEA_SIZE : 0;
}

function withPattern(image: PeImage, references: readonly number[], around: NonNullable<StringRefSpec['around']>): number[] {
  const starts: number[] = [];
  for (const reference of references) {
    const start = reference - around.leaAt;
    if (patternMatches(around.pattern, image.read(start, around.pattern.bytes.length))) starts.push(start);
  }
  return starts.sort((left, right) => left - right);
}

function readSpec(spec: Readonly<Record<string, unknown>>): StringRefSpec {
  if (typeof spec.string !== 'string' || spec.string === '') throw new DefinitionError('string_ref needs a non-empty "string"');
  const target = (spec.target ?? 'reference') as (typeof TARGETS)[number];
  if (!TARGETS.includes(target)) throw new DefinitionError(`string_ref "target" must be one of ${TARGETS.join(', ')}`);
  const section = typeof spec.section === 'string' ? spec.section : DEFAULT_SECTION;
  if (spec.pattern === undefined) {
    if (spec.lea_at !== undefined) throw new DefinitionError('string_ref "lea_at" needs a "pattern"');
    return { text: spec.string, section, target };
  }
  if (target !== 'reference') throw new DefinitionError('string_ref with a "pattern" locates the pattern, so "target" must be "reference"');
  const pattern = parseBytePattern(spec.pattern, 'string_ref pattern');
  const leaAt = spec.lea_at;
  if (typeof leaAt !== 'number' || !Number.isInteger(leaAt) || leaAt < 0 || leaAt + LEA_SIZE > pattern.bytes.length) {
    throw new DefinitionError('string_ref "lea_at" must be the position of a 7-byte lea inside the pattern');
  }
  return { text: spec.string, section, target, around: { pattern, leaAt } };
}

/**
 * RVAs where `text` followed by a zero byte is stored. The linker merges a string into the tail of
 * a longer one that ends the same way, so a match need not start a string; only the code that
 * loads one of these addresses decides which is meant.
 */
function stringAddresses(image: PeImage, text: string, sectionName: string): number[] {
  const data = Buffer.from(image.sectionBytes(sectionName));
  const needle = Buffer.concat([Buffer.from(text, 'utf8'), Buffer.of(0)]);
  const base = image.section(sectionName).rva;
  const found: number[] = [];
  for (let at = data.indexOf(needle); at >= 0; at = data.indexOf(needle, at + 1)) found.push(base + at);
  return found;
}

/** Every rip-relative lea in .text, by the address it loads. */
function leaIndex(image: PeImage): ReadonlyMap<number, number[]> {
  return image.cached('string_ref:lea', () => {
    const text = image.sectionBytes('.text');
    const base = image.section('.text').rva;
    const view = new DataView(text.buffer, text.byteOffset, text.byteLength);
    const index = new Map<number, number[]>();
    for (let at = 0; at + LEA_SIZE <= text.length; at++) {
      // REX.W (48) or REX.WR (4c), opcode 8d, ModRM with mod 00 and r/m 101 (rip-relative).
      if ((text[at] !== 0x48 && text[at] !== 0x4c) || text[at + 1] !== 0x8d || (text[at + 2]! & 0xc7) !== 0x05) continue;
      const address = base + at + LEA_SIZE + view.getInt32(at + 3, true);
      const list = index.get(address);
      if (list) list.push(base + at);
      else index.set(address, [base + at]);
    }
    return index;
  });
}
