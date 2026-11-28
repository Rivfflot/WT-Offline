/**
 * The char service's answer shapes (implementation notes; aces.exe 2.61.0.37,
 * CharServerClient::handleReqResult at 0x336d590):
 * - data: HTTP 200, a compression marker ('i') and a binary BLK (`loadBlkFromAnswer`, 0x336fd60);
 * - raw-blk: HTTP 200, a bare binary BLK with no compression marker, for `online_storage`
 *   endpoints (`GetMetaHandler` 0x46659c0 and `LoadingHandler` 0x4667930 -> `0x3280a50`);
 * - json: HTTP 200, UTF-8 JSON for custom JSON actions;
 * - done: HTTP 200 with a body starting "!OK", for requests that expect no data;
 * - error: a body starting "!ERROR:" followed by an error code.
 */
import { encodeBlk, formatBlkText, type BlkBlock } from '@wto/blk';
import type { ServiceResponse } from '../transport/exchange.ts';
import { encodeDataAnswer } from './char-payload.ts';

export type CharAnswer =
  | { readonly kind: 'data'; readonly blk: BlkBlock }
  | { readonly kind: 'raw-blk'; readonly blk: BlkBlock }
  | { readonly kind: 'json'; readonly data: unknown }
  | { readonly kind: 'done' }
  | { readonly kind: 'error'; readonly code: string };

export function toResponse(answer: CharAnswer): ServiceResponse {
  switch (answer.kind) {
    case 'data':
      return { status: 200, headers: BINARY, body: encodeDataAnswer(answer.blk), logNotes: { responseText: formatBlkText(answer.blk) } };
    case 'raw-blk':
      return { status: 200, headers: BINARY, body: encodeBlk(answer.blk), logNotes: { responseText: formatBlkText(answer.blk) } };
    case 'json': {
      const body = JSON.stringify(answer.data);
      return { status: 200, headers: JSON_HEADERS, body, logNotes: { responseText: body } };
    }
    case 'done':
      return { status: 200, headers: TEXT, body: '!OK' };
    case 'error':
      return { status: 200, headers: TEXT, body: `!ERROR:${answer.code}` };
  }
}

const BINARY = { 'content-type': 'application/octet-stream' };
const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };
const TEXT = { 'content-type': 'text/plain' };
