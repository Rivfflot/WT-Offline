/**
 * The hash strings that name downloadable-content files: base32 of the file's SHA-1, a dash,
 * and base32 of the file's size, e.g. "<32 chars>-<1..8 chars>".
 *
 * Source: aces.exe 2.61.0.37. The client checks the shape (34..41 characters, '-' at
 * position 32, no '.' after it; 0xd3f257 for dldata_s.info, 0xd3741a for a downloaded file),
 * decodes the size with the alphabet a-z = 0..25, 2-7 = 26..31, most significant digit first
 * (0xd37588), compares it with the file's size, then hashes the file with SHA-1 (0xd37642,
 * initial value ends in 0xc3d2e1f0) and compares the base32 of that (0xd37744). The alphabet
 * is RFC 4648 base32 in lower case.
 */
import { createHash } from 'node:crypto';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';

export function contentHash(content: Uint8Array): string {
  const sha1 = createHash('sha1').update(content).digest();
  return `${base32Bytes(sha1)}-${base32Number(content.length)}`;
}

/** RFC 4648 base32 without padding; 20 bytes of SHA-1 give exactly 32 characters. */
function base32Bytes(bytes: Uint8Array): string {
  let text = '';
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      text += ALPHABET[(buffer >> bits) & 31];
    }
    buffer &= (1 << bits) - 1;
  }
  if (bits > 0) text += ALPHABET[(buffer << (5 - bits)) & 31];
  return text;
}

function base32Number(value: number): string {
  let text = '';
  let rest = value;
  do {
    text = ALPHABET[rest % 32] + text;
    rest = Math.floor(rest / 32);
  } while (rest > 0);
  return text;
}
