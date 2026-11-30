/**
 * Login service: the yuplay2 login component's protocol.
 *
 * Sign-in with login and password (loginURL, an HTML form POST with login, password, v=2):
 * the answer fields are the ones the component reads on success
 * (DagorEngine prog/1stPartyLibs/yuplay2auth/session/yu_sessionLoginBase.cpp,
 * CommonLoginAction::parseServerAnswer). Fields read as strings are sent as strings, the
 * expiry is sent as an integer.
 *
 * The component's other requests (token sign-in, version checks and so on) are answered with
 * status ERROR and marked unhandled in the traffic log until they are implemented.
 */
import type { AccountStore } from '../accounts/account-store.ts';
import type { LogNotes, Service, ServiceRequest, ServiceResponse } from '../transport/exchange.ts';
import { redactLoginForm } from './form-redaction.ts';
import { issueCredentials } from './session-credentials.ts';
import { yuplayAnswer } from './yuplay-answer.ts';

/** Hosts of the login component's default addresses. */
const LOGIN_HOSTS = new Set(['auth.gaijinent.com', 'auth-fallback.gaijinent.com', 'login.gaijin.net', 'api.gaijinent.com', 'yupmaster.gaijinent.com']);
const SIGN_IN_PATH = '/login.php';
/** Paths of login-component requests that can arrive without the host segment (see exchange.ts). */
const HOSTLESS_PATH = /\.php$/;

export class LoginService implements Service {
  readonly name = 'login';
  readonly #accounts: AccountStore;

  constructor(accounts: AccountStore) {
    this.#accounts = accounts;
  }

  accepts(request: ServiceRequest): boolean {
    if (request.originalHost !== undefined) return LOGIN_HOSTS.has(request.originalHost);
    return HOSTLESS_PATH.test(request.path);
  }

  handle(request: ServiceRequest): ServiceResponse {
    const redactedRequestBody = redactLoginForm(request.body);
    const response = request.method === 'POST' && request.path === SIGN_IN_PATH
      ? this.#signIn(request)
      : withNotes(yuplayAnswer('ERROR', {}, `${request.path} not implemented`), { unhandled: true });
    return withNotes(response, { redactedRequestBody, requestText: redactedRequestBody });
  }

  #signIn(request: ServiceRequest): ServiceResponse {
    const form = new URLSearchParams(request.body.toString('utf8'));
    const login = form.get('login')?.trim() ?? '';
    const password = form.get('password') ?? '';
    if (!login) return yuplayAnswer('LOGINERROR', {}, 'sign-in: empty login');

    const result = this.#accounts.signIn(login, password);
    if (result.kind !== 'signed-in') {
      const problem = result.kind === 'unknown-login' ? 'account not registered' : 'wrong password';
      return yuplayAnswer('LOGINERROR', {}, `sign-in ${login}: ${problem}`);
    }

    const { account } = result;
    const credentials = issueCredentials(account);
    return yuplayAnswer('OK', {
      login: account.login,
      nick: account.nick,
      user_id: account.userId,
      token: credentials.token,
      jwt: credentials.jwt,
      // Mark local offline accounts as email-verified so the hangar never shows the Gaijin email verification prompt.
      tags: 'email_verified',
      lang: 'en',
      country: '',
      token_exp: credentials.expires,
      nickorig: account.nick,
      nicksfx: '',
      meta: {},
    }, `sign-in ${login} -> user ${account.userId}`);
  }
}

function withNotes(response: ServiceResponse, notes: LogNotes): ServiceResponse {
  return { ...response, logNotes: { ...response.logNotes, ...notes } };
}
