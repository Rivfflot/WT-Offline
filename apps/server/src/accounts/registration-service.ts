import type { Service, ServiceRequest, ServiceResponse } from '../transport/exchange.ts';
import { createStaticWebSite, parseJsonBody } from '../web-ui/web-helpers.ts';
import type { AccountStore } from './account-store.ts';

export const REGISTRATION_PATH = '/_wto/register';
const PAGE_PATH = '/register';
const PAGE = createStaticWebSite(new URL('../web-ui/web/', import.meta.url), ['register.html']);
const MAX_REQUEST_BYTES = 8192;

export class RegistrationService implements Service {
  readonly name = 'registration';
  readonly #accounts: AccountStore;

  constructor(accounts: AccountStore) {
    this.#accounts = accounts;
  }

  accepts(request: ServiceRequest): boolean {
    return request.originalHost === undefined &&
      ((request.path === PAGE_PATH && request.method === 'GET') || request.path === REGISTRATION_PATH);
  }

  handle(request: ServiceRequest): ServiceResponse {
    if (request.path === PAGE_PATH) {
      const page = PAGE.serve('register.html', 'local registration')!;
      return {
        ...page,
        headers: {
          ...page.headers,
          'content-security-policy': "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
          'cache-control': 'no-store',
        },
      };
    }
    if (request.method !== 'POST') return registrationReply(405, { error: 'method' });
    const host = request.headers.host;
    const origin = request.headers.origin;
    if (!host || !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host) ||
        (origin !== undefined && origin !== 'http://' + host.toLowerCase())) {
      return registrationReply(403, { error: 'origin' });
    }
    if (request.headers['content-type']?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json' ||
        request.body.length > MAX_REQUEST_BYTES) {
      return registrationReply(400, { error: 'invalid-input' });
    }
    const { login, password, nick } = parseJsonBody(request.body);
    if (typeof login !== 'string' || typeof password !== 'string' || typeof nick !== 'string') {
      return registrationReply(400, { error: 'invalid-input' });
    }
    try {
      const registered = this.#accounts.register(login, password, nick);
      if (registered.kind !== 'registered') {
        return registrationReply(registered.kind === 'already-registered' ? 409 : 400, { error: registered.kind });
      }
      const { userId, nick: displayName } = registered.account;
      return registrationReply(201, { userId, nick: displayName });
    } catch (error) {
      console.error('[registration] saving the account failed:', error);
      return registrationReply(500, { error: 'failed' });
    }
  }
}

function registrationReply(status: number, payload: object): ServiceResponse {
  return {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    body: JSON.stringify(payload),
    logNotes: {
      summary: 'local account registration',
      redactedRequestBody: '[registration data redacted]',
      omitResponseBody: true,
    },
  };
}
