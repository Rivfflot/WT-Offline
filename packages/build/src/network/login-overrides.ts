/**
 * Settings of an environment block's `yuplay` sub-block, which the game hands to its login
 * component.
 *
 * The URL keys get a local URL built from the login component's default address for that
 * key, so the local service sees which login request was meant. Only `loginURL`'s default is
 * certain (https://auth.gaijinent.com/login.php); the others are matched by name to the
 * addresses in the executable's string table.
 *
 * The host keys replace the host of every other login-related address, so those requests
 * stay on this machine as well.
 */
import { hostPort, localUrl, LOOPBACK, type LocalEndpoint } from './local-endpoint.ts';

const URL_DEFAULTS: ReadonlyArray<readonly [key: string, host: string, path: string]> = [
  ['loginURL', 'auth.gaijinent.com', '/login.php'],
  ['tagUserURL', 'auth.gaijinent.com', '/tag.php'],
  ['userStokenURL', 'api.gaijinent.com', '/user_stoken.php'],
  ['stokenLoginURL', 'api.gaijinent.com', '/login_stoken.php'],
  ['versionURL', 'yupmaster.gaijinent.com', '/yuitem/get_version.php'],
  ['yupURL', 'yupmaster.gaijinent.com', '/yuitem/get_yup.php'],
];

const HOST_KEYS = ['authHost', 'ssoHost', 'storeApiHost', 'authFallbackHost'];

export function loginOverrides(endpoint: LocalEndpoint): ReadonlyArray<readonly [key: string, value: string]> {
  return [
    ...URL_DEFAULTS.map(([key, host, path]) => [key, localUrl(endpoint, host, path)] as const),
    ...HOST_KEYS.map((key) => [key, hostPort(endpoint)] as const),
    ['fallbackIP', LOOPBACK],
  ];
}
