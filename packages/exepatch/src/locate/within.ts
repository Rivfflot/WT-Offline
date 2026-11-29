/**
 * Find a byte pattern inside the function that contains an already located site. The function
 * range comes from the exception directory. Searching one function instead of the whole code
 * section lets a short pattern, such as the one instruction that reads a structure field, be
 * unique, and ties it to the function it was written for.
 *
 *   { "method": "within", "in": "mplayer_add_score", "pattern": "f3 0f 2a 84 81 ?? ?? ?? ??" }
 *
 * "in" names a site resolved earlier in the same definition set.
 */
import { parseBytePattern, patternMatches } from '../byte-pattern.ts';
import { DefinitionError, LocateError } from '../errors.ts';
import type { PeImage } from '../pe-image.ts';
import type { LocateContext } from './index.ts';

export const METHOD = 'within';
export const KEYS: readonly string[] = ['in', 'pattern'];

export function locateWithin(image: PeImage, spec: Readonly<Record<string, unknown>>, context: LocateContext): number[] {
  if (typeof spec.in !== 'string') throw new DefinitionError('within needs the name of a located site in "in"');
  const anchor = context.sites.get(spec.in);
  if (anchor === undefined) throw new LocateError(`site "${spec.in}" that this one is searched in is unavailable`);
  const range = image.functionContaining(anchor);
  if (!range) throw new LocateError(`site "${spec.in}" at 0x${anchor.toString(16)} is in no known function`);
  const pattern = parseBytePattern(spec.pattern, 'within pattern');
  const code = image.read(range.begin, range.end - range.begin);
  const hits: number[] = [];
  for (let at = 0; at + pattern.bytes.length <= code.length; at++) {
    if (patternMatches(pattern, code, at)) hits.push(range.begin + at);
  }
  return hits;
}

export function withinLength(spec: Readonly<Record<string, unknown>>): number {
  return parseBytePattern(spec.pattern, 'within pattern').bytes.length;
}
