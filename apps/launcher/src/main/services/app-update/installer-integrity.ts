import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { MAX_INSTALLER_BYTES } from '../../../shared/schemas/app-update.ts';

const SIGNATURE_DOMAIN = Buffer.from('WTOffline launcher release v1\n', 'utf8');
const PORTABLE_SIGNATURE_DOMAIN = Buffer.from('WTOffline launcher portable release v1\n', 'utf8');

export function launcherSignaturePayload(manifest: Uint8Array): Uint8Array {
  return Buffer.concat([SIGNATURE_DOMAIN, manifest]);
}

export function portableSignaturePayload(manifest: Uint8Array): Uint8Array {
  return Buffer.concat([PORTABLE_SIGNATURE_DOMAIN, manifest]);
}

export async function installerDigest(path: string, limit = MAX_INSTALLER_BYTES): Promise<{ size: number; sha256: string }> {
  const hash = createHash('sha256');
  let size = 0;
  for await (const chunk of createReadStream(path)) {
    size += (chunk as Buffer).length;
    if (size > limit) throw new Error('The installer is larger than expected.');
    hash.update(chunk as Buffer);
  }
  return { size, sha256: hash.digest('hex') };
}
