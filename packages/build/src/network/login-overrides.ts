/**
 * Settings of an environment block's `yuplay` sub-block, which the game hands to its login
 * component.
 *
 * The URL keys get a local URL built from the login component's default address for that
 * key, so the local service sees which login request was meant. Only `loginURL`'s default is
 * certain (https://auth.gaijinent.com/login.php); the others are matched by name to the
 * addresses in the executable's string table.
 *
 * The host-only keys (authHost, ssoHost, storeApiHost, authFallbackHost) and `fallbackIP` are
 * intentionally not set: the host keys replace only the host name while keeping port 443, and
 * `fallbackIP` (yu_init.cpp) substitutes a bare IP literal on port 443 when DNS fails — both
 * strip the original Host/SNI domain and bypass wto_ws.dll's DNS-based routing. Leaving the
 * Gaijin host names in place lets wto_ws.dll resolve them to 127.0.0.2 and route their TLS
 * connections to the local service port with the original Host and SNI intact.
 */
import { localUrl, type LocalEndpoint } from './local-endpoint.ts';

const URL_DEFAULTS: ReadonlyArray<readonly [key: string, host: string, path: string]> = [
  ['loginURL', 'auth.gaijinent.com', '/login.php'],
  ['tagUserURL', 'auth.gaijinent.com', '/tag.php'],
  ['userStokenURL', 'api.gaijinent.com', '/user_stoken.php'],
  ['stokenLoginURL', 'api.gaijinent.com', '/login_stoken.php'],
  ['versionURL', 'yupmaster.gaijinent.com', '/yuitem/get_version.php'],
  ['yupURL', 'yupmaster.gaijinent.com', '/yuitem/get_yup.php'],
];

export function loginOverrides(endpoint: LocalEndpoint): ReadonlyArray<readonly [key: string, value: string]> {
  return URL_DEFAULTS.map(([key, host, path]) => [key, localUrl(endpoint, host, path)] as const);
}
