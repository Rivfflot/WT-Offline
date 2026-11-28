/**
 * char service: profiles and player actions.
 *
 * The client names the action in the request header "action" (request headers assembled at
 * aces.exe 0x336c590). Requests carry no "userid" header; the player is identified by
 * "uidhint", the user id from the sign-in answer (implementation notes; added by
 * EconomicSerializeJob::doJob, 0x2968a5). The local server trusts uidhint as it is: there
 * is nothing to protect on a single-player machine.
 *
 * An action with no handler yet gets a data answer holding an empty BLK and is marked
 * unhandled in the traffic log. handleReqResult treats any 200 answer that is not "!ERROR:"
 * or "!RETRY" as success for both data requests and requests that expect "!OK", so this
 * default lets the client continue and reveal what it asks for next.
 */
import { emptyBlock } from '@wto/blk';
import type { Service, ServiceRequest, ServiceResponse } from '../transport/exchange.ts';
import type { CharActionHandler } from './char-action.ts';
import { toResponse, type CharAnswer } from './char-answers.ts';
import { decodeRequestPayload } from './char-payload.ts';

const CHAR_HOST = /^char-[a-z0-9-]+\.warthunder\.com$/;

export class CharService implements Service {
  readonly name = 'char';
  readonly #actions: ReadonlyMap<string, CharActionHandler>;

  constructor(actions: ReadonlyMap<string, CharActionHandler>) {
    this.#actions = actions;
  }

  accepts(request: ServiceRequest): boolean {
    return request.originalHost !== undefined && CHAR_HOST.test(request.originalHost);
  }

  handle(request: ServiceRequest): ServiceResponse {
    const action = header(request, 'action') ?? '(no action header)';
    const payload = decodeRequestPayload(request.body);
    const handler = this.#actions.get(action);
    const answer: CharAnswer = handler
      ? handler({
        userId: header(request, 'uidhint'),
        payload: payload.blk,
        rawText: payload.text,
        rawBody: request.body,
        headerParam: (name) => header(request, name.toLowerCase()),
      })
      : { kind: 'data', blk: emptyBlock() };
    const response = toResponse(answer);
    return {
      ...response,
      logNotes: {
        ...response.logNotes,
        summary: `${action} [request body: ${payload.form}] -> ${answer.kind}${answer.kind === 'error' ? ` ${answer.code}` : ''}`,
        unhandled: !handler,
        requestText: payload.text,
      },
    };
  }
}

function header(request: ServiceRequest, name: string): string | undefined {
  const value = request.headers[name];
  const text = Array.isArray(value) ? value[0] : value;
  return text ? text : undefined;
}
