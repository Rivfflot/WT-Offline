/** Fetch and cache only public media named in the bundled store manifest. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ServiceResponse } from '../server/exchange.ts';
import { writeFileAtomic } from '../storage/atomic-file.ts';

export const STORE_MEDIA_PREFIX = 'store-media/';

const CDN = 'https://static-store.gaijin.net/';
const MANIFEST = new URL('./web/official-store-media.json', import.meta.url);
const CONTENT_TYPES: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg', webm: 'video/webm', mp4: 'video/mp4',
};

interface StoreMediaEntry {
  readonly cover: string;
  readonly screenshots?: readonly string[];
  readonly videos?: readonly string[];
}

function knownAssets(): ReadonlyMap<string, string> {
  const { byProduct } = JSON.parse(readFileSync(MANIFEST, 'utf8')) as { byProduct: Record<string, StoreMediaEntry> };
  const assets = new Map<string, string>();
  for (const entry of Object.values(byProduct)) {
    for (const path of [entry.cover, ...entry.screenshots ?? [], ...entry.videos ?? []]) {
      const type = CONTENT_TYPES[path.slice(path.lastIndexOf('.') + 1)];
      if (type && /^(?:img\/|video\/)[a-z0-9/_-]+\.(?:jpg|mp4|webm)$/i.test(path)) assets.set(path, type);
    }
  }
  return assets;
}

export class StoreMediaCache {
  readonly #assets = knownAssets();
  readonly #packFolder: string;
  readonly #cacheFolder: string;
  readonly #pending = new Map<string, Promise<Buffer | undefined>>();
  readonly #retryAfter = new Map<string, number>();

  constructor(dataFolder: string) {
    this.#packFolder = join(dataFolder, 'asset-pack', new URL(CDN).hostname);
    this.#cacheFolder = join(dataFolder, 'cache', 'store-media');
  }

  async serve(path: string, range: string | undefined): Promise<ServiceResponse> {
    const type = this.#assets.get(path);
    if (!type) return { status: 404, logNotes: { summary: 'unknown store media' } };
    const cachedPath = join(this.#cacheFolder, path);
    const bytes = readCached(join(this.#packFolder, path)) ?? readCached(cachedPath)
      ?? await this.#downloadOnce(path, type, cachedPath);

    const logNotes = { summary: 'store media: ' + path, omitResponseBody: true };
    if (!bytes) {
      return { status: 503, headers: { 'cache-control': 'no-store' }, logNotes: { ...logNotes, summary: 'store media unavailable: ' + path } };
    }

    const headers = { 'content-type': type, 'cache-control': 'public, max-age=86400', 'accept-ranges': 'bytes' };
    if (!range) return { status: 200, headers: { ...headers, 'content-length': String(bytes.length) }, body: bytes, logNotes };
    const span = parseRange(range, bytes.length);
    if (!span) return { status: 416, headers: { ...headers, 'content-range': `bytes */${bytes.length}` }, logNotes };
    const [first, last] = span;
    const body = bytes.subarray(first, last + 1);
    return {
      status: 206,
      headers: { ...headers, 'content-range': `bytes ${first}-${last}/${bytes.length}`, 'content-length': String(body.length) },
      body,
      logNotes,
    };
  }

  async #downloadOnce(path: string, type: string, cachedPath: string): Promise<Buffer | undefined> {
    if ((this.#retryAfter.get(path) ?? 0) > Date.now()) return undefined;
    const pending = this.#pending.get(path);
    if (pending) return pending;

    const work = downloadAsset(path, type).then((bytes) => {
      if (bytes) {
        this.#retryAfter.delete(path);
        try { writeFileAtomic(cachedPath, bytes); } catch { /* The response is usable even if the disk cache is unavailable. */ }
      } else {
        this.#retryAfter.set(path, Date.now() + 30_000);
      }
      return bytes;
    }).finally(() => { this.#pending.delete(path); });
    this.#pending.set(path, work);
    return work;
  }
}

function readCached(path: string): Buffer | undefined {
  if (!existsSync(path)) return undefined;
  try {
    const bytes = readFileSync(path);
    return bytes.length ? bytes : undefined;
  } catch {
    return undefined;
  }
}

async function downloadAsset(path: string, type: string): Promise<Buffer | undefined> {
  const video = type.startsWith('video/');
  const signal = AbortSignal.timeout(video ? 20_000 : 7_500);
  for (let attempt = 0; attempt < 2 && !signal.aborted; attempt++) {
    try {
      const response = await fetch(new URL(path, CDN), { signal, redirect: 'error' });
      if (response.ok && response.headers.get('content-type')?.split(';', 1)[0] === type) {
        return await readMediaBody(response, (video ? 64 : 8) * 1024 * 1024);
      }
      await response.body?.cancel();
      if (response.status < 500) return undefined;
    } catch {
      // Retry a transient connection error within the original time limit.
    }
  }
  return undefined;
}

async function readMediaBody(response: Response, limit: number): Promise<Buffer | undefined> {
  const reader = response.body?.getReader();
  if (!reader) return undefined;
  try {
    if (Number(response.headers.get('content-length')) > limit) {
      await reader.cancel();
      return undefined;
    }
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return bytes ? Buffer.concat(chunks, bytes) : undefined;
      bytes += value.length;
      if (bytes > limit) {
        await reader.cancel();
        return undefined;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

function parseRange(range: string, size: number): readonly [number, number] | undefined {
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (!match[1] && !match[2])) return undefined;

  if (!match[1]) {
    const count = Number(match[2]);
    return Number.isSafeInteger(count) && count > 0 ? [Math.max(0, size - count), size - 1] : undefined;
  }

  const from = Number(match[1]);
  const to = match[2] ? Number(match[2]) : size - 1;
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from >= size || to < from) return undefined;
  return [from, Math.min(to, size - 1)];
}
