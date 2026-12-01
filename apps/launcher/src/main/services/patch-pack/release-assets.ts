import type { Readable } from 'node:stream';
import { net, type IncomingMessage } from 'electron';
import { PatchPackError } from '@wto/patcher';
import type { ReleaseSource } from './release-feed.ts';

const GITHUB_ASSET_HOSTS = new Set(['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com']);
export const UPDATE_USER_AGENT = 'WTOffline-Launcher';
export const RELEASE_MANIFEST_MAX_BYTES = 64 * 1024;
export const RELEASE_SIGNATURE_MAX_BYTES = 1024;

export class FeedUnreachableError extends Error {
  override readonly name = 'FeedUnreachableError';
}

function isReleaseAsset(value: string, source: ReleaseSource): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    return !source.githubDownloads || (!url.port && GITHUB_ASSET_HOSTS.has(url.hostname));
  } catch {
    return false;
  }
}

/** Download over HTTPS, including redirects, without sending session credentials. */
export function requestReleaseAsset(
  url: URL, signal: AbortSignal, source: ReleaseSource,
): Promise<IncomingMessage & Readable> {
  if (signal.aborted) return Promise.reject(new FeedUnreachableError('The release download timed out.'));
  if (!isReleaseAsset(url.href, source)) {
    return Promise.reject(new FeedUnreachableError('The release asset URL is not allowed.'));
  }
  return new Promise((resolve, reject) => {
    const request = net.request({ url: url.href, credentials: 'omit', redirect: 'manual' });
    request.setHeader('User-Agent', UPDATE_USER_AGENT);
    const cleanup = (): void => signal.removeEventListener('abort', abort);
    const fail = (error: FeedUnreachableError): void => {
      cleanup();
      reject(error);
      request.abort();
    };
    const abort = (): void => fail(new FeedUnreachableError('The release download timed out.'));
    signal.addEventListener('abort', abort, { once: true });

    request.once('error', (error) => {
      cleanup();
      reject(new FeedUnreachableError('The release asset could not be downloaded.', { cause: error }));
    });
    request.on('redirect', (_status, _method, destination) => {
      if (isReleaseAsset(destination, source)) request.followRedirect();
      else fail(new FeedUnreachableError('The release asset redirected to a disallowed URL.'));
    });
    request.once('response', (response) => {
      if (response.statusCode !== 200) {
        fail(new FeedUnreachableError(`The update source answered HTTP ${response.statusCode} for a release asset.`));
        return;
      }
      const stream = response as IncomingMessage & Readable;
      stream.once('end', cleanup);
      stream.once('close', cleanup);
      resolve(stream);
    });
    request.end();
  });
}

export async function* releaseAssetChunks(response: Readable): AsyncGenerator<Buffer> {
  try {
    for await (const chunk of response) yield chunk as Buffer;
  } catch (error) {
    throw new FeedUnreachableError('The release asset download was interrupted.', { cause: error });
  }
}

export async function readReleaseAsset(
  url: URL, limit: number, signal: AbortSignal, source: ReleaseSource,
): Promise<Uint8Array> {
  const response = await requestReleaseAsset(url, signal, source);
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of releaseAssetChunks(response)) {
    size += chunk.length;
    if (size > limit) throw new PatchPackError('size', 'the release asset is larger than expected');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
