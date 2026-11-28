/** What a char action handler gets and returns. Handlers belong to the rules layer's domains. */
import type { BlkBlock } from '@wto/blk';
import type { CharAnswer } from './char-answers.ts';

export interface CharActionContext {
  /** From the request's uidhint header; undefined when the client sent none. */
  readonly userId: string | undefined;
  /** The request's BLK parameters, when the body carried a BLK. */
  readonly payload: BlkBlock | undefined;
  /** Raw UTF-8 request body text, for EATT_JSON_REQUEST custom actions. */
  readonly rawText: string;
  /** Raw request body bytes, for compressed or PBBD-framed cloud-settings uploads. */
  readonly rawBody?: Uint8Array;
  /**
   * A request parameter sent as an HTTP header: char_request_blk_from_server (scripts
   * charRequestBlk) sends the top-level parameters of its BLK that way and no body (lab round
   * 22: cln_get_users_terse_info with a "usersList" header). Header names arrive lower-cased,
   * so the lookup ignores case.
   */
  readonly headerParam: (name: string) => string | undefined;
}

export type CharActionHandler = (context: CharActionContext) => CharAnswer;
