/**
 * Byte patterns as written in patch definitions: hex bytes separated by spaces, "??" for a byte
 * that is not fixed, e.g. "48 83 3d ?? ?? ?? ?? 00". Signatures, the expected original bytes of
 * an edit and the bytes an edit writes all use this form.
 *
 * In a signature or an expected original a "??" matches any byte; in the bytes to write it is a
 * hole that a fixup fills (fixups.ts).
 */
import { DefinitionError } from './errors.ts';

export const WILDCARD = '??';

export interface BytePattern {
  /** The fixed bytes; 0 where the pattern has a wildcard. */
  readonly bytes: Uint8Array;
  /** true where the byte is fixed. */
  readonly fixed: readonly boolean[];
}

export function parseBytePattern(text: unknown, where: string): BytePattern {
  if (typeof text !== 'string') throw new DefinitionError(`${where} must be a string of hex bytes`);
  const tokens = text.split(/\s+/).filter(Boolean);
  if (!tokens.length) throw new DefinitionError(`${where} is empty`);
  const bytes = new Uint8Array(tokens.length);
  const fixed = tokens.map((token, index) => {
    if (token === WILDCARD) return false;
    if (!/^[0-9a-fA-F]{2}$/.test(token)) throw new DefinitionError(`${where}: token must be a hex byte or ${WILDCARD}, got "${token}"`);
    bytes[index] = Number.parseInt(token, 16);
    return true;
  });
  return { bytes, fixed };
}

export function patternMatches(pattern: BytePattern, data: Uint8Array, start = 0): boolean {
  if (start < 0 || start + pattern.bytes.length > data.length) return false;
  return pattern.fixed.every((isFixed, index) => !isFixed || data[start + index] === pattern.bytes[index]);
}

export function formatBytePattern(pattern: BytePattern): string {
  return Array.from(pattern.bytes, (byte, index) => (pattern.fixed[index] ? byte.toString(16).padStart(2, '0') : WILDCARD)).join(' ');
}

export function formatBytes(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(' ');
}
