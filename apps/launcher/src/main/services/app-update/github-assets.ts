import type { Readable } from 'node:stream';
import { net, type IncomingMessage } from 'electron';
import { FeedUnreachableError } from '../patch-pack/release-feed.ts';

const ASSET_HOSTS = new Set(['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com']);

function isGithubAsset(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && ASSET_HOSTS.has(url.hostname) && !url.port && !url.username && !url.password;
  } catch {
    return false;
  }
}

/** Request only GitHub assets, including every redirect, without sending session credentials. */
export async function requestGithubAsset(url: URL, signal: AbortSignal): Promise<IncomingMessage & Readable> {
  signal.throwIfAborted();
  if (!isGithubAsset(url.href)) throw new FeedUnreachableError('The release asset is outside GitHub.');
  return new Promise((resolve, reject) => {
    const request = net.request({ url: url.href, credentials: 'omit', redirect: 'manual' });
    request.setHeader('User-Agent', 'WTOffline-Launcher');
    const abort = (): void => {
      cleanup();
      reject(signal.reason);
      request.abort();
    };
    const cleanup = (): void => signal.removeEventListener('abort', abort);
    signal.addEventListener('abort', abort, { once: true });

    request.once('error', (error) => {
      cleanup();
      reject(new FeedUnreachableError(error.message));
    });
    request.on('redirect', (_status, _method, destination) => {
      if (isGithubAsset(destination)) request.followRedirect();
      else {
        cleanup();
        reject(new FeedUnreachableError('The release asset redirected outside GitHub.'));
        request.abort();
      }
    });
    request.once('response', (response) => {
      if (response.statusCode !== 200) {
        cleanup();
        reject(new FeedUnreachableError(`GitHub answered HTTP ${response.statusCode} for a release asset.`));
        request.abort();
        return;
      }
      // The request's writable side can close before the response arrives.
      const stream = response as IncomingMessage & Readable;
      stream.once('end', cleanup);
      stream.once('close', cleanup);
      resolve(stream);
    });
    request.end();
  });
}

export async function readGithubAsset(url: URL, limit: number, signal: AbortSignal): Promise<Uint8Array> {
  const response = await requestGithubAsset(url, signal);
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response) {
    const bytes = chunk as Buffer;
    size += bytes.length;
    if (size > limit) throw new Error('Release metadata is larger than expected.');
    chunks.push(bytes);
  }
  return Buffer.concat(chunks);
}
