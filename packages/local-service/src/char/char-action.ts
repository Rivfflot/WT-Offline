/** What a char action handler gets and returns. Handlers belong to the rules layer's domains. */
import type { BlkBlock } from '@wto/blk';
import type { CharAnswer } from './char-answers.ts';

export interface CharActionContext {
  /** From the request's uidhint header; undefined when the client sent none. */
  readonly userId: string | undefined;
  /** The request's BLK parameters, when the body carried a BLK. */
  readonly payload: BlkBlock | undefined;
}

export type CharActionHandler = (context: CharActionContext) => CharAnswer;
