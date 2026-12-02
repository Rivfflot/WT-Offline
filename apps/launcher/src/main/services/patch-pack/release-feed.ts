/**
 * The launcher and adaptation pack channels share an anonymous, GitHub-compatible release list.
 * The primary release source is tried first, followed by any player-configured mirror and default fallbacks.
 */
import { net } from 'electron';
import {
  compareAppVersions, comparePackVersions, packFileNames, packVersionOfTag, PatchPackError, patchPackTuning,
} from '@wto/patcher';
import { z } from 'zod';
import { AppReleaseVersionSchema, launcherReleaseFiles, portableLauncherReleaseFiles } from '@shared/schemas/app-update.ts';
import { releaseRepositoryUrl } from '@shared/update-source.ts';
import { getSettings } from '../config/settings-store.ts';
import { FeedUnreachableError, UPDATE_USER_AGENT } from './release-assets.ts';

export interface ReleaseSource {
  readonly feed: URL;
  readonly githubDownloads: URL | null;
}

export interface PortableReleaseAssets {
  readonly archive: URL;
  readonly manifest: URL;
  readonly signature: URL;
}

export interface LauncherRelease {
  readonly source: ReleaseSource;
  readonly version: string;
  readonly notes: string;
  readonly installer: URL;
  readonly manifest: URL;
  readonly signature: URL;
  readonly portable?: PortableReleaseAssets;
}

export interface PackReleaseFiles {
  readonly source: ReleaseSource;
  readonly version: string;
  readonly publishedAt: string | null;
  readonly zipUrl: URL;
  readonly signatureUrl: URL;
  readonly manifestUrl: URL;
}

interface ReleaseByChannel {
  launcher: LauncherRelease;
  pack: PackReleaseFiles;
}

type ReleaseChannel = keyof ReleaseByChannel;
type ReleaseVersions = { [Channel in ReleaseChannel]: Map<string, ReleaseByChannel[Channel]> };

interface ReleaseListing {
  readonly versions: ReleaseVersions;
  readonly incomplete: Readonly<Partial<Record<ReleaseChannel, string>>>;
  readonly pageLimit: number | null;
}

/** Thrown when the list ends at the configured page limit without finding a newer release. */
export class ReleasePageLimitError extends Error {
  override readonly name = 'ReleasePageLimitError';
}

const GITHUB_HEADERS = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
const MAX_RELEASE_NOTES_CHARS = 64 * 1024;
const ReleaseAsset = z.object({ name: z.string(), browser_download_url: z.string().optional() });
const LauncherReleaseEntry = z.object({
  draft: z.literal(false),
  prerelease: z.literal(false),
  assets: z.array(ReleaseAsset),
  body: z.string().nullable().optional(),
});

const listings = new Map<string, Promise<ReleaseListing>>();

function releaseSource(repository: URL): ReleaseSource {
  const githubPath = repository.origin === 'https://github.com' ? repository.pathname
    : repository.origin === 'https://api.github.com'
      ? /^\/repos(\/[\w.-]+\/[\w.-]+)(?:\/releases)?$/.exec(repository.pathname)?.[1]
      : null;
  if (githubPath) {
    return {
      feed: new URL(`https://api.github.com/repos${githubPath}/releases`),
      githubDownloads: new URL(`https://github.com${githubPath}/releases/download/`),
    };
  }
  const feed = new URL(repository);
  if (!feed.pathname.endsWith('/releases')) feed.pathname = `${feed.pathname.replace(/\/$/, '')}/releases`;
  return { feed, githubDownloads: null };
}

export function sameReleaseSource(a: ReleaseSource, b: ReleaseSource): boolean {
  return a.githubDownloads && b.githubDownloads
    ? a.feed.href.toLowerCase() === b.feed.href.toLowerCase()
    : a.feed.href === b.feed.href;
}

/** Keep a check or download on its preferred source until that source becomes unavailable. */
export async function withReleaseSources<T>(
  read: (source: ReleaseSource) => Promise<T>, preferred?: ReleaseSource,
): Promise<T> {
  const tuning = patchPackTuning();
  const candidates: ReleaseSource[] = [];
  const add = (url: URL | null): void => {
    if (!url) return;
    const source = releaseSource(url);
    if (!candidates.some((existing) => sameReleaseSource(existing, source))) candidates.push(source);
  };
  add(releaseRepositoryUrl(tuning.primarySource));
  add(releaseRepositoryUrl((await getSettings()).updateMirrorUrl));
  for (const fallback of tuning.fallbackSources) add(releaseRepositoryUrl(fallback));
  if (candidates.length === 0) throw new FeedUnreachableError('No valid release sources are configured.');

  const ordered = preferred
    ? [preferred, ...candidates.filter((source) => !sameReleaseSource(source, preferred))]
    : candidates;

  let lastError: unknown;
  for (let index = 0; index < ordered.length; index += 1) {
    const current = ordered[index]!;
    try {
      return await read(current);
    } catch (error) {
      if (!(error instanceof FeedUnreachableError || error instanceof ReleasePageLimitError)) throw error;
      lastError = error;
      const next = ordered[index + 1];
      if (next) console.info(`[release-feed] ${current.feed.hostname} was unavailable, trying ${next.feed.hostname}.`);
    }
  }
  throw lastError;
}

function listingFor(source: ReleaseSource): Promise<ReleaseListing> {
  const key = source.feed.href;
  const existing = listings.get(key);
  if (existing) return existing;
  const pending = readProjectReleases(source).finally(() => { listings.delete(key); });
  listings.set(key, pending);
  return pending;
}

export async function newestProjectRelease<Channel extends ReleaseChannel>(
  channel: Channel, installedVersion: string | null, source: ReleaseSource,
): Promise<ReleaseByChannel[Channel] | null> {
  const { versions, incomplete, pageLimit } = await listingFor(source);
  const compare = channel === 'launcher' ? compareAppVersions : comparePackVersions;
  let candidate: ReleaseByChannel[Channel] | null = null;
  for (const release of versions[channel].values()) {
    if (!candidate || compare(release.version, candidate.version) > 0) candidate = release;
  }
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

/** The fallback must supply the same release the player selected. */
export async function projectReleaseVersion<Channel extends ReleaseChannel>(
  channel: Channel, version: string, source: ReleaseSource,
): Promise<ReleaseByChannel[Channel]> {
  const release = (await listingFor(source)).versions[channel].get(version);
  if (!release) throw new FeedUnreachableError(`This update source does not have the files for ${version}.`);
  return release;
}

async function readProjectReleases(source: ReleaseSource): Promise<ReleaseListing> {
  const tuning = patchPackTuning();
  const versions: ReleaseVersions = { launcher: new Map(), pack: new Map() };
  const incomplete: Partial<Record<ReleaseChannel, string>> = {};
  const url = new URL(source.feed);
  url.searchParams.set('per_page', String(tuning.releasePageSize));
  const headers = {
    Accept: 'application/json', 'User-Agent': UPDATE_USER_AGENT,
    ...(source.githubDownloads ? GITHUB_HEADERS : {}),
  };
  for (let page = 1; page <= tuning.maxReleasePages; page += 1) {
    url.searchParams.set('page', String(page));
    const result = await requestReleasePage(url, headers, tuning.requestTimeoutMs);
    collectReleases(result.releases, versions, incomplete, source);
    // GitHub does not sort release pages by tag version.
    if (!result.hasNextPage) return { versions, incomplete, pageLimit: null };
  }
  console.info(`[release-feed] More releases exist after the configured limit of ${tuning.maxReleasePages} pages.`);
  return { versions, incomplete, pageLimit: tuning.maxReleasePages };
}

async function requestReleasePage(url: URL, headers: Record<string, string>, timeoutMs: number) {
  try {
    const response = await net.fetch(url.href, { credentials: 'omit', headers, signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) throw new FeedUnreachableError(`The update source answered HTTP ${response.status} for a release page.`);
    const releases: unknown = await response.json();
    if (!Array.isArray(releases)) throw new FeedUnreachableError('The update source did not return a release list.');
    const hasNextPage = /;\s*rel="next"\s*(?:,|$)/i.test(response.headers.get('link') ?? '');
    return { releases: releases as readonly unknown[], hasNextPage };
  } catch (error) {
    if (error instanceof FeedUnreachableError) throw error;
    throw new FeedUnreachableError('The update source could not be read.', { cause: error });
  }
}

function collectReleases(
  entries: readonly unknown[], versions: ReleaseVersions, incomplete: Partial<Record<ReleaseChannel, string>>, source: ReleaseSource,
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
      const launcher = launcherRelease(release, version.data, source);
      if (launcher) versions.launcher.set(launcher.version, launcher);
      else if (!incomplete.launcher || compareAppVersions(version.data, incomplete.launcher) > 0) incomplete.launcher = version.data;
      continue;
    }

    const version = packVersionOfTag(tag);
    if (!version) continue;
    const pack = packRelease(release, version, tag, source);
    if (pack) versions.pack.set(pack.version, pack);
    else if (!incomplete.pack || comparePackVersions(version, incomplete.pack) > 0) incomplete.pack = version;
  }
}

function assetUrls(assets: readonly unknown[], tag: string, source: ReleaseSource): Map<string, URL> {
  const urls = new Map<string, URL>();
  for (const asset of assets) {
    const parsed = ReleaseAsset.safeParse(asset);
    if (!parsed.success) continue;
    const { name, browser_download_url: download } = parsed.data;
    if (source.githubDownloads) {
      urls.set(name, new URL(`${tag}/${encodeURIComponent(name)}`, source.githubDownloads));
      continue;
    }
    const url = download ? URL.parse(download, source.feed.href) : null;
    if (url?.protocol === 'https:' && !url.username && !url.password) urls.set(name, url);
  }
  return urls;
}

function launcherRelease(entry: Record<string, unknown>, version: string, source: ReleaseSource): LauncherRelease | null {
  const parsed = LauncherReleaseEntry.safeParse(entry);
  if (!parsed.success) return null;
  const { assets, body } = parsed.data;
  const names = launcherReleaseFiles(version);
  const portableNames = portableLauncherReleaseFiles(version);
  const urls = assetUrls(assets, `v${version}`, source);
  const installer = urls.get(names.installer);
  const manifest = urls.get(names.manifest);
  const signature = urls.get(names.signature);
  if (!installer || !manifest || !signature) return null;
  const portableArchive = urls.get(portableNames.archive);
  const portableManifest = urls.get(portableNames.manifest);
  const portableSignature = urls.get(portableNames.signature);
  const portable = portableArchive && portableManifest && portableSignature
    ? { archive: portableArchive, manifest: portableManifest, signature: portableSignature }
    : undefined;
  return {
    source,
    version,
    notes: body?.trim().slice(0, MAX_RELEASE_NOTES_CHARS) ?? '',
    installer,
    manifest,
    signature,
    ...(portable ? { portable } : {}),
  };
}

function packRelease(release: Record<string, unknown>, version: string, tag: string, source: ReleaseSource): PackReleaseFiles | null {
  if (!Array.isArray(release['assets'])) return null;
  const urls = assetUrls(release['assets'], tag, source);
  const names = packFileNames(version);
  const zipUrl = urls.get(names.zip);
  const signatureUrl = urls.get(names.signature);
  const manifestUrl = urls.get(names.manifest);
  if (!zipUrl || !signatureUrl || !manifestUrl) return null;
  const publishedAt = typeof release['published_at'] === 'string' ? release['published_at'] : null;
  return { source, version, publishedAt, zipUrl, signatureUrl, manifestUrl };
}
