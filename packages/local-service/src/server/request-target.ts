/** Split a request URL into the original Gaijin host (when present), the path and the query. */

export interface RequestTarget {
  readonly originalHost: string | undefined;
  readonly path: string;
  readonly query: URLSearchParams;
}

/**
 * The build only moves Gaijin hosts and external IPv4 addresses into the path (packages/build,
 * network/address-rewrite.ts uses the same domain list), so only those count as a host
 * segment; "/login.php" is a path, not a host.
 */
const GAIJIN_DOMAINS = ['gaijin.net', 'gaijinent.com', 'warthunder.com', 'gaijin.ops'];
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

export function parseRequestTarget(url: string): RequestTarget {
  const parsed = new URL(url, 'http://local');
  const segments = parsed.pathname.split('/');
  const first = (segments[1] ?? '').toLowerCase();
  if (isHostSegment(first)) return { originalHost: first, path: `/${segments.slice(2).join('/')}`, query: parsed.searchParams };
  return { originalHost: undefined, path: parsed.pathname, query: parsed.searchParams };
}

function isHostSegment(segment: string): boolean {
  return IPV4.test(segment) || GAIJIN_DOMAINS.some((domain) => segment === domain || segment.endsWith(`.${domain}`));
}
