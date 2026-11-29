/**
 * Find a site by a byte pattern with wildcards, e.g. "41 57 41 56 48 81 ec ?? ?? ?? ??".
 *
 * Wildcards cover what legitimately differs between builds: addresses inside rip-relative
 * operands and the targets of relative calls and jumps. Patterns are produced on the
 * development side (tools/, which has a disassembler) and stored in the definition.
 *
 * The search uses the longest run of fixed bytes as an anchor, then checks the whole pattern
 * at each anchor match.
 */
import { parseBytePattern, patternMatches, type BytePattern } from '../byte-pattern.ts';
import { DefinitionError } from '../errors.ts';
import type { PeImage } from '../pe-image.ts';

export const METHOD = 'signature';
export const KEYS: readonly string[] = ['section', 'pattern'];
const DEFAULT_SECTION = '.text';
const HIT_LIMIT = 8;

export function locateSignature(image: PeImage, spec: Readonly<Record<string, unknown>>): number[] {
  const sectionName = typeof spec.section === 'string' ? spec.section : DEFAULT_SECTION;
  const pattern = parseBytePattern(spec.pattern, 'signature pattern');
  const anchor = longestFixedRun(pattern);
  const data = image.sectionBytes(sectionName);
  const base = image.section(sectionName).rva;

  const haystack = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const hits: number[] = [];
  for (let from = 0; hits.length < HIT_LIMIT;) {
    const found = haystack.indexOf(anchor.bytes, from);
    if (found < 0) break;
    const start = found - anchor.position;
    if (patternMatches(pattern, data, start)) hits.push(base + start);
    from = found + 1;
  }
  return hits;
}

/** Number of bytes a signature covers. */
export function signatureLength(spec: Readonly<Record<string, unknown>>): number {
  return parseBytePattern(spec.pattern, 'signature pattern').bytes.length;
}

function longestFixedRun(pattern: BytePattern): { position: number; bytes: Buffer } {
  let best = { position: 0, length: 0 };
  let runStart = 0;
  pattern.fixed.forEach((isFixed, index) => {
    if (!isFixed) {
      runStart = index + 1;
      return;
    }
    if (index + 1 - runStart > best.length) best = { position: runStart, length: index + 1 - runStart };
  });
  if (!best.length) throw new DefinitionError('signature pattern has no fixed bytes');
  return { position: best.position, bytes: Buffer.from(pattern.bytes.subarray(best.position, best.position + best.length)) };
}
