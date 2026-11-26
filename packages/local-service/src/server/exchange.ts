/**
 * One HTTP request from the game and the answer to it, as the services see them.
 *
 * The build points every Gaijin URL at the local service with the original host as the first
 * path segment: https://char-lw-….warthunder.com/char becomes
 * http://127.0.0.1:<port>/char-lw-….warthunder.com/char. Requests whose host the login
 * component replaced on its own (YU2_AUTH_HOST and the like keep only the path) arrive
 * without that segment; originalHost is then undefined.
 */
import type { IncomingHttpHeaders } from 'node:http';

export interface ServiceRequest {
  readonly method: string;
  readonly originalHost: string | undefined;
  /** Path below the original host, starting with '/', without the query. */
  readonly path: string;
  readonly query: URLSearchParams;
  readonly headers: IncomingHttpHeaders;
  readonly body: Buffer;
}

export interface ServiceResponse {
  readonly status: number;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: Uint8Array | string;
  /** Readable extras for the traffic log (decoded BLK and the like); never sent to the game. */
  readonly logNotes?: LogNotes;
}

export interface LogNotes {
  /** Short text for the one-line summary, e.g. the char action name. */
  readonly summary?: string;
  /** True when no service implements this request yet and a default answer was given. */
  readonly unhandled?: boolean;
  /**
   * The request body with secrets (passwords and the like) masked. When a service sets it,
   * the traffic log stores this instead of the body the game sent.
   */
  readonly redactedRequestBody?: string;
  readonly requestText?: string;
  readonly responseText?: string;
  /** Public media bytes can already be recovered from the local media cache. */
  readonly omitResponseBody?: boolean;
}

/** A Gaijin service emulated by the local service (one protocol-layer module each). */
export interface Service {
  readonly name: string;
  accepts(request: ServiceRequest): boolean;
  handle(request: ServiceRequest): ServiceResponse | Promise<ServiceResponse>;
}
