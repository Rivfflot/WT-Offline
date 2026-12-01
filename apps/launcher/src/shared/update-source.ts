/** Parse a repository URL that can be used with the release update protocol. */
export function releaseRepositoryUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null;
    url.pathname = url.pathname.replace(/\/+$/, '').replace(/\.git$/, '') || '/';
    if (url.origin === 'https://github.com' && !/^\/[\w.-]+\/[\w.-]+$/.test(url.pathname)) return null;
    return url;
  } catch {
    return null;
  }
}
