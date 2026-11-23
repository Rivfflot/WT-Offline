/**
 * The char service's three kinds of answer (implementation notes; aces.exe 2.61.0.37,
 * CharServerClient::handleReqResult at 0x336d590):
 * - data: HTTP 200, a compression marker and a BLK;
 * - done: HTTP 200 with a body starting "!OK", for requests that expect no data;
 * - error: a body starting "!ERROR:" followed by an error code.
 */
import { formatBlkText, type BlkBlock } from '@wto/blk';
import type { ServiceResponse } from '../server/exchange.ts';
import { encodeDataAnswer } from './char-payload.ts';

export type CharAnswer =
  | { readonly kind: 'data'; readonly blk: BlkBlock }
  | { readonly kind: 'done' }
  | { readonly kind: 'error'; readonly code: string };

export function toResponse(answer: CharAnswer): ServiceResponse {
  switch (answer.kind) {
    case 'data':
      return { status: 200, headers: BINARY, body: encodeDataAnswer(answer.blk), logNotes: { responseText: formatBlkText(answer.blk) } };
    case 'done':
      return { status: 200, headers: TEXT, body: '!OK' };
    case 'error':
      return { status: 200, headers: TEXT, body: `!ERROR:${answer.code}` };
  }
}

const BINARY = { 'content-type': 'application/octet-stream' };
const TEXT = { 'content-type': 'text/plain' };
