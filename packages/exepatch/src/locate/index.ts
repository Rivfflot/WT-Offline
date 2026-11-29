/**
 * Ways to find a site. Each method returns every RVA it matched; it never picks a winner among
 * several matches, the caller requires exactly one.
 */
import { DefinitionError } from '../errors.ts';
import type { PeImage } from '../pe-image.ts';
import * as signature from './signature.ts';

export interface LocateMethod {
  /** Keys of a locate block this method reads, besides "method" and "captures". */
  readonly keys: readonly string[];
  locate(image: PeImage, spec: Readonly<Record<string, unknown>>): number[];
  /** Number of bytes from the site that the method checked; captures must lie inside them. */
  length(spec: Readonly<Record<string, unknown>>): number;
}

const METHODS: ReadonlyMap<string, LocateMethod> = new Map([
  [signature.METHOD, { keys: signature.KEYS, locate: signature.locateSignature, length: signature.signatureLength }],
]);

export function locateMethod(method: unknown): LocateMethod {
  const found = typeof method === 'string' ? METHODS.get(method) : undefined;
  if (!found) throw new DefinitionError(`unknown locate method "${String(method)}"; known: ${[...METHODS.keys()].join(', ')}`);
  return found;
}
