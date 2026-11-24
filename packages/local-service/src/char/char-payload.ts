/**
 * Bodies exchanged with the char service.
 *
 * Answers carrying data are a compression marker followed by a binary BLK; the client loads
 * them with loadBlkFromAnswer (aces.exe 0x336fd60). We always send them uncompressed.
 *
 * What the client sends in request bodies is not established yet, so
 * decoding is attempted in the forms that are plausible (marked or bare binary BLK, form
 * text) and the traffic log records which form it was.
 */
import { decodeBlk, encodeBlk, formatBlkText, type BlkBlock } from '@wto/blk';
import { describePbbdForLog, isPbbdStream } from '../cloud-settings/cloud-settings-codec.ts';
import { markUncompressed, unpackMarked } from './compression-marker.ts';

export function encodeDataAnswer(blk: BlkBlock): Uint8Array {
  return markUncompressed(encodeBlk(blk));
}

export interface DecodedPayload {
  /** How the body was laid out, for the traffic log. */
  readonly form: string;
  readonly blk?: BlkBlock;
  /** Readable rendering for the traffic log. */
  readonly text: string;
}

const BINARY_BLK_LABELS = new Set([1, 2, 3, 6]);

export function decodeRequestPayload(body: Uint8Array): DecodedPayload {
  if (body.length === 0) return { form: 'empty', text: '' };
  try {
    if (isPbbdStream(body)) {
      return { form: 'PBBD stream', text: describePbbdForLog(body) };
    }
    const marked = unpackMarked(body);
    if (marked) {
      if (!marked.data) return { form: `marked ${marked.method}, not unpacked`, text: '' };
      return describeBlk(`marked ${marked.method}`, marked.data);
    }
    if (BINARY_BLK_LABELS.has(body[0]!)) return describeBlk('bare binary BLK', body);
  } catch (error) {
    return { form: `undecodable (${(error as Error).message})`, text: '' };
  }
  return { form: 'text', text: Buffer.from(body).toString('utf8') };
}

function describeBlk(form: string, bytes: Uint8Array): DecodedPayload {
  const blk = decodeBlk(bytes);
  return { form, blk, text: formatBlkText(blk) };
}
