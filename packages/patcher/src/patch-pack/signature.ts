/**
 * Ed25519 signatures for project releases.
 *
 * The private key never enters the repository: the release workflow reads it from the GitHub
 * secret PATCH_SIGNING_KEY, and the developer keeps a backup outside the repository. The public
 * key is committed at packages/patcher/keys/patch-pack-signing.pub.pem; the launcher accepts a
 * downloaded pack only when its signature verifies against it. The signature covers the zip bytes
 * as downloaded, and the `.sig` file holds it in base64.
 */
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify, type KeyObject } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PatchPackError } from './patch-pack-error.ts';

export const SIGNING_PUBLIC_KEY_FILE = fileURLToPath(new URL('../../keys/patch-pack-signing.pub.pem', import.meta.url));

export interface SigningKeyPair {
  readonly publicKeyPem: string;
  readonly privateKeyPem: string;
}

export function generateSigningKeys(): SigningKeyPair {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return {
    publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  };
}

/** The committed public key, or null when no key has been generated yet. */
export function packSigningPublicKey(): string | null {
  return existsSync(SIGNING_PUBLIC_KEY_FILE) ? readFileSync(SIGNING_PUBLIC_KEY_FILE, 'utf8') : null;
}

export function signEd25519(bytes: Uint8Array, privateKeyPem: string): string {
  const key = ed25519Key(() => createPrivateKey(privateKeyPem), 'private');
  return `${sign(null, bytes, key).toString('base64')}\n`;
}

export function verifyEd25519(bytes: Uint8Array, signatureText: string, publicKeyPem: string): boolean {
  const key = ed25519Key(() => createPublicKey(publicKeyPem), 'public');
  const signature = Buffer.from(signatureText.trim(), 'base64');
  if (signature.length !== 64) return false;
  return verify(null, bytes, key, signature);
}

export { signEd25519 as signPatchPack, verifyEd25519 as verifyPatchPack };

function ed25519Key(read: () => KeyObject, kind: 'private' | 'public'): KeyObject {
  let key: KeyObject;
  try {
    key = read();
  } catch (error) {
    throw new PatchPackError('key', `the ${kind} signing key is not readable: ${(error as Error).message}`);
  }
  if (key.asymmetricKeyType !== 'ed25519') throw new PatchPackError('key', `the ${kind} signing key is not an Ed25519 key`);
  return key;
}
