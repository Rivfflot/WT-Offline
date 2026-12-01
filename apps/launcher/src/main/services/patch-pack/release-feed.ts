/**
 * The launcher and adaptation pack channels share GitHub's public Releases list.
 * Requests send no account, no cookie and nothing about the player.
 */
import { net } from 'electron';
import {
  compareAppVersions, comparePackVersions, packFileNames, packVersionOfTag, PatchPackError, patchPackTuning,
} from '@wto/patcher';
import { z } from 'zod';
import { AppReleaseVersionSchema, launcherReleaseFiles } from '@shared/schemas/app-update.ts';

export interface LauncherRelease {
  readonly version: string;
  readonly notes: string;
  readonly installer: URL;
  readonly manifest: URL;
  readonly signature: URL;
}

export interface PackReleaseFiles {
  readonly version: string;
  readonly publishedAt: string | null;
  readonly zipUrl: string;
  readonly signatureUrl: string;
  readonly manifestUrl: string;
}

interface ReleaseCandidates {
  launcher: LauncherRelease | null;
  pack: PackReleaseFiles | null;
}

type ReleaseChannel = keyof ReleaseCandidates;

interface ReleaseListing {
  readonly candidates: ReleaseCandidates;
  readonly incomplete: Readonly<Partial<Record<ReleaseChannel, string>>>;
  readonly pageLimit: number | null;
}

/** Thrown when GitHub cannot be reached or answers with an error. */
export class FeedUnreachableError extends Error {
  override readonly name = 'FeedUnreachableError';
}

/** Thrown when the list ends at the configured page limit without finding a newer release. */
export class ReleasePageLimitError extends Error {
  override readonly name = 'ReleasePageLimitError';
}

const HEADERS = { Accept: 'application/vnd.github+json', 'User-Agent': 'WTOffline-Launcher', 'X-GitHub-Api-Version': '2022-11-28' };
const LauncherReleaseEntry = z.object({
  draft: z.literal(false),
  prerelease: z.literal(false),
  assets: z.array(z.object({ name: z.string() })),
  body: z.string().nullable().optional(),
});

let listing: Promise<ReleaseListing> | null = null;

/** Share the in-flight scan when the launcher checks both release channels at startup. */
export async function newestProjectRelease<Channel extends ReleaseChannel>(
  channel: Channel, installedVersion: string | null,
): Promise<ReleaseCandidates[Channel]> {
  listing ??= readProjectReleases().finally(() => { listing = null; });
  const { candidates, incomplete, pageLimit } = await listing;
  const candidate = candidates[channel];
  const compare = channel === 'launcher' ? compareAppVersions : comparePackVersions;
  if (candidate && (installedVersion === null || compare(candidate.version, installedVersion) > 0)) return candidate;
  if (pageLimit !== null) {
    throw new ReleasePageLimitError(`No newer ${channel} release was confirmed within ${pageLimit} pages.`);
  }
  const partial = incomplete[channel];
  if (partial && (!candidate || installedVersion === null || compare(partial, installedVersion) > 0)) {
    throw new PatchPackError('contents', `Release ${partial} for the ${channel} channel is missing required files.`);
  }
  return candidate;
}

async function readProjectReleases(): Promise<ReleaseListing> {
  const tuning = patchPackTuning();
  const candidates: ReleaseCandidates = { launcher: null, pack: null };
  const incomplete: Partial<Record<ReleaseChannel, string>> = {};
  const url = `https://api.github.com/repos/${tuning.repository}/releases?per_page=${tuning.releasePageSize}`;
  for (let page = 1; page <= tuning.maxReleasePages; page += 1) {
    const response = await request(`${url}&page=${page}`, HEADERS, tuning.requestTimeoutMs);
    if (!response.ok) throw new FeedUnreachableError(`GitHub answered HTTP ${response.status} for release page ${page}`);
    const releases: unknown = await response.json();
    if (!Array.isArray(releases)) throw new PatchPackError('contents', 'the release list is not a list');
    collectReleases(releases, candidates, incomplete, tuning.repository);
    const hasNextPage = /;\s*rel="next"\s*(?:,|$)/i.test(response.headers.get('link') ?? '');
    // GitHub does not sort release pages by tag version.
    if (!hasNextPage) {
      return { candidates, incomplete, pageLimit: null };
    }
  }
  console.info(`[release-feed] More releases exist after the configured limit of ${tuning.maxReleasePages} pages.`);
  return { candidates, incomplete, pageLimit: tuning.maxReleasePages };
}

function collectReleases(
  entries: readonly unknown[], candidates: ReleaseCandidates, incomplete: Partial<Record<ReleaseChannel, string>>, repository: string,
): void {
  for (const entry of entries) {
    if (typeof entry !== 'object' || entry === null) continue;
    const release = entry as Record<string, unknown>;
    const tag = release['tag_name'];
    if (typeof tag !== 'string' || release['draft'] === true) continue;

    if (tag.startsWith('v')) {
      if (release['prerelease'] === true) continue;
      const version = AppReleaseVersionSchema.safeParse(tag.slice(1));
      if (!version.success) continue;
      const launcher = launcherRelease(release, version.data, repository);
      if (!launcher) {
        const missing = incomplete.launcher;
        if (!missing || compareAppVersions(version.data, missing) > 0) incomplete.launcher = version.data;
      } else if (!candidates.launcher || compareAppVersions(launcher.version, candidates.launcher.version) > 0) {
        candidates.launcher = launcher;
      }
      continue;
    }

    const version = packVersionOfTag(tag);
    if (!version) continue;
    const pack = packRelease(release, version);
    if (!pack) {
      const missing = incomplete.pack;
      if (!missing || comparePackVersions(version, missing) > 0) incomplete.pack = version;
    } else if (!candidates.pack || comparePackVersions(pack.version, candidates.pack.version) > 0) {
      candidates.pack = pack;
    }
  }
}

function launcherRelease(entry: Record<string, unknown>, version: string, repository: string): LauncherRelease | null {
  const parsed = LauncherReleaseEntry.safeParse(entry);
  if (!parsed.success) return null;
  const { assets, body } = parsed.data;
  const names = launcherReleaseFiles(version);
  const present = new Set(assets.map(({ name }) => name));
  if (!Object.values(names).every((name) => present.has(name))) return null;
  const directory = `https://github.com/${repository}/releases/download/v${version}/`;
  return {
    version,
    notes: body?.trim().slice(0, 1600) ?? '',
    installer: new URL(names.installer, directory),
    manifest: new URL(names.manifest, directory),
    signature: new URL(names.signature, directory),
  };
}

function packRelease(release: Record<string, unknown>, version: string): PackReleaseFiles | null {
  if (!Array.isArray(release['assets'])) return null;
  const urls = new Map<string, string>();
  for (const asset of release['assets'] as unknown[]) {
    if (typeof asset !== 'object' || asset === null) continue;
    const { name, browser_download_url: download } = asset as Record<string, unknown>;
    if (typeof name === 'string' && typeof download === 'string' && download.startsWith('https://')) urls.set(name, download);
  }
  const names = packFileNames(version);
  const zipUrl = urls.get(names.zip);
  const signatureUrl = urls.get(names.signature);
  const manifestUrl = urls.get(names.manifest);
  if (!zipUrl || !signatureUrl || !manifestUrl) return null;
  const publishedAt = typeof release['published_at'] === 'string' ? release['published_at'] : null;
  return { version, publishedAt, zipUrl, signatureUrl, manifestUrl };
}

/** Download a release file, refusing anything larger than `maxBytes`. */
export async function downloadReleaseFile(url: string, maxBytes: number): Promise<Uint8Array> {
  const tuning = patchPackTuning();
  const response = await request(url, { 'User-Agent': HEADERS['User-Agent'] }, tuning.requestTimeoutMs);
  if (!response.ok) throw new FeedUnreachableError(`HTTP ${response.status} for ${url}`);
  const declared = Number(response.headers.get('content-length') ?? '0');
  if (declared > maxBytes) throw new PatchPackError('size', `${url} is ${declared} bytes, more than ${maxBytes}`);
  const content = new Uint8Array(await response.arrayBuffer());
  if (content.length > maxBytes) throw new PatchPackError('size', `${url} is more than ${maxBytes} bytes`);
  return content;
}

async function request(url: string, headers: Record<string, string>, timeoutMs: number): Promise<Response> {
  try {
    return await net.fetch(url, { credentials: 'omit', headers, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    throw new FeedUnreachableError(`${url}: ${(error as Error).message}`);
  }
}
