/**
 * The local service's TLS certificate: the network hook library sends
 * the game's https connections to the local service's port, which answers them with this
 * self-signed certificate. It is made on first start and kept in <data folder>/tls/; it is
 * only ever presented to the game, never installed in the system's certificate store.
 *
 * Key: ECDSA P-256. Certificate: X.509 v3, subject and issuer "WTOffline local service",
 * signed with ecdsa-with-SHA256, valid from yesterday for 20 years.
 */
import { generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { writeFileAtomic } from '../../storage/atomic-file.ts';
import { derBitString, derExplicit, derObjectId, derSequence, derSet, derSmallInteger, derUnsignedInteger, derUtcTime, derUtf8String } from './der.ts';

const FOLDER = 'tls';
const KEY_FILE = 'local-service.key';
const CERTIFICATE_FILE = 'local-service.crt';
const COMMON_NAME = 'WTOffline local service';
const ECDSA_WITH_SHA256 = '1.2.840.10045.4.3.2';
const COMMON_NAME_ID = '2.5.4.3';
const VALID_YEARS = 20;

export interface TlsCredentials {
  readonly key: string;
  readonly certificate: string;
}

export function loadOrCreateCredentials(dataFolder: string): TlsCredentials {
  const folder = join(dataFolder, FOLDER);
  const keyPath = join(folder, KEY_FILE);
  const certificatePath = join(folder, CERTIFICATE_FILE);
  if (existsSync(keyPath) && existsSync(certificatePath)) {
    return { key: readFileSync(keyPath, 'utf8'), certificate: readFileSync(certificatePath, 'utf8') };
  }
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const credentials = {
    key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    certificate: pem('CERTIFICATE', selfSignedCertificate(privateKey, publicKey)),
  };
  writeFileAtomic(keyPath, credentials.key);
  writeFileAtomic(certificatePath, credentials.certificate);
  return credentials;
}

function selfSignedCertificate(privateKey: KeyObject, publicKey: KeyObject): Buffer {
  const name = derSequence(derSet(derSequence(derObjectId(COMMON_NAME_ID), derUtf8String(COMMON_NAME))));
  const algorithm = derSequence(derObjectId(ECDSA_WITH_SHA256));
  const notBefore = new Date(Date.now() - 24 * 3600 * 1000);
  const notAfter = new Date(notBefore);
  notAfter.setUTCFullYear(notAfter.getUTCFullYear() + VALID_YEARS);
  const serial = randomBytes(16);
  serial[0]! &= 0x7f;
  const toBeSigned = derSequence(
    derExplicit(0, derSmallInteger(2)),
    derUnsignedInteger(serial),
    algorithm,
    name,
    derSequence(derUtcTime(notBefore), derUtcTime(notAfter)),
    name,
    publicKey.export({ type: 'spki', format: 'der' }),
  );
  const signature = sign('sha256', toBeSigned, { key: privateKey, dsaEncoding: 'der' });
  return derSequence(toBeSigned, algorithm, derBitString(signature));
}

function pem(label: string, der: Buffer): string {
  const lines = der.toString('base64').match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}
