/**
 * Encrypted matching traffic, used in both directions once mlogin.login has been sent
 * (the client installs the session key for sending and receiving at aces.exe 2.61.0.37
 * 0x55cc3c0).
 *
 * Each envelope (send: 0x55ccb0a, receive: 0x55cb125..0x55cb4b4):
 *   bytes 0..3   ciphertext length, little endian
 *   bytes 4..15  IV material; the IV is these 16 header bytes with bytes 0..3 set to zero
 *   bytes 16..   AES-128-CBC ciphertext with PKCS#7 padding (cipher NID 419, no
 *                EVP_CIPHER_CTX_set_padding call)
 * The plaintext is ordinary matching packets (matching-frame.ts).
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const HEADER_BYTES = 16;
const MAX_CIPHERTEXT_BYTES = 0x100000;

export class EnvelopeReader {
  readonly #key: Buffer;
  #pending: Buffer = Buffer.alloc(0);

  constructor(sessionKey: Buffer) {
    this.#key = sessionKey;
  }

  /** Decrypted bytes of every complete envelope received so far. */
  push(chunk: Buffer): Buffer[] {
    this.#pending = this.#pending.length === 0 ? chunk : Buffer.concat([this.#pending, chunk]);
    const plaintexts: Buffer[] = [];
    while (this.#pending.length >= HEADER_BYTES) {
      const length = this.#pending.readUInt32LE(0);
      if (length === 0 || length >= MAX_CIPHERTEXT_BYTES) throw new Error(`matching: bad encrypted envelope length ${length}`);
      if (this.#pending.length < HEADER_BYTES + length) break;
      const iv = Buffer.from(this.#pending.subarray(0, HEADER_BYTES));
      iv.writeUInt32LE(0, 0);
      const decipher = createDecipheriv('aes-128-cbc', this.#key, iv);
      const ciphertext = this.#pending.subarray(HEADER_BYTES, HEADER_BYTES + length);
      plaintexts.push(Buffer.concat([decipher.update(ciphertext), decipher.final()]));
      this.#pending = this.#pending.subarray(HEADER_BYTES + length);
    }
    return plaintexts;
  }
}

export function sealEnvelope(sessionKey: Buffer, plaintext: Uint8Array): Buffer {
  const header = Buffer.alloc(HEADER_BYTES);
  randomBytes(HEADER_BYTES - 4).copy(header, 4);
  const iv = Buffer.from(header); // bytes 0..3 are still zero
  const cipher = createCipheriv('aes-128-cbc', sessionKey, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  header.writeUInt32LE(ciphertext.length, 0);
  return Buffer.concat([header, ciphertext]);
}
