/**
 * Content signature generation for `inventory-proxy` HTTP responses.
 *
 * Source: aces.exe 2.61.0.37:
 * - `scripts/inventory/inventoryContentSign.nut` calls `inventory.addContentPublicKey(pem)`
 *   (`0x459b090 -> 0x4e6e840 -> 0x4e6ea30`), storing the SPKI DER public key on the inventory
 *   `CharServerClient` (`[client + 0x58]`).
 * - `CharServerClient::loadOnlineDataCore` (`0x336ec10`) / `saveOnlineDataCore` (`0x3370bd0`)
 *   captures HTTP response headers `chardContentSign` and `chardContentSignHashAlgo` (`0x336f5d0`),
 *   and `0x336d590` (`0x336d9ac..0x336da05`) verifies the raw HTTP response body via `0x4e6eba0`
 *   -> `0x3c38270` (`EVP_get_digestbyname` + single-line Base64 decode + `EVP_VerifyFinal`
 *   RSASSA-PKCS1-v1_5). When `content_sign_check` is enabled (`GetItemDefsClient`), worker
 *   `0x40cc070` requires verification code `1`, otherwise returning `CONTENT_SIGN_VALIDATION_FAILED`.
 *
 * GUI patch `inventory/local-content-public-key` replaces Gaijin's public key in
 * `inventoryContentSign.nut` with the public key paired with `local-inventory-content.key.pem`.
 */
import { createPrivateKey, sign, type KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ServiceResponse } from '../../transport/exchange.ts';

const CONTENT_SIGN_HASH_ALGO = 'SHA256';
const SIGNING_ALGORITHM = 'RSA-SHA256';

let contentKey: KeyObject | undefined;

function localContentKey(): KeyObject {
  contentKey ??= createPrivateKey(readFileSync(join(import.meta.dirname, 'local-inventory-content.key.pem')));
  return contentKey;
}

/** Build a UTF-8 JSON response signed with `chardContentSign` and `chardContentSignHashAlgo`. */
export function signedInventoryJsonResponse(payload: unknown, summary?: string): ServiceResponse {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  const signature = sign(SIGNING_ALGORITHM, body, localContentKey()).toString('base64');
  return {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      chardContentSign: signature,
      chardContentSignHashAlgo: CONTENT_SIGN_HASH_ALGO,
    },
    body,
    ...(summary ? { logNotes: { summary } } : {}),
  };
}
