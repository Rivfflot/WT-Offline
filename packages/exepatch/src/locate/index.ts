/**
 * Ways to find a patch site. Each method returns every RVA it matched; it never picks a
 * winner among several matches, the caller requires exactly one.
 */
import { DefinitionError } from '../errors.ts';
import type { PeImage } from '../pe-image.ts';
import * as signature from './signature.ts';

export type Locator = (image: PeImage, spec: Readonly<Record<string, unknown>>) => number[];

const METHODS: ReadonlyMap<string, Locator> = new Map([[signature.METHOD, signature.locateSignature]]);

export function locatorFor(method: string): Locator {
  const locator = METHODS.get(method);
  if (!locator) throw new DefinitionError(`unknown locate method "${method}"; known: ${[...METHODS.keys()].join(', ')}`);
  return locator;
}
