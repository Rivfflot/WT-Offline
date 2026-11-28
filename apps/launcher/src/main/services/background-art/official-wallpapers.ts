import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { net } from 'electron';
import { z } from 'zod';
import { readJsonOr, writeJsonAtomic } from '../../util/atomic-json.ts';
import { artCacheFolder } from './art-cache.ts';

/**
 * Background pictures from the game website's public wallpaper gallery (the player may turn this
 * off). Only public pictures are fetched: no sign-in, no cookies. The list of the newest
 * wallpapers is refreshed at most once a day; a picture is downloaded when it is first shown and
 * kept in the cache, so pictures seen once stay available without a connection.
 *
 * Each gallery entry is a `showcase__item` with a `data-identity` id, a 279x157 thumbnail and a
 * 1920x1080 download on staticfiles.warthunder.com.
 */

const GALLERY_PAGES = ['https://warthunder.com/en/media/wallpapers/', 'https://warthunder.com/en/media/wallpapers/page/2'];
const PICTURE_HOST = 'staticfiles.warthunder.com';
const LIST_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const PAGE_TIMEOUT_MS = 4000;
const PICTURE_TIMEOUT_MS = 20000;
/** Downloaded pictures kept beyond the current list, newest first. */
const KEEP_PICTURES = 40;

/** Gallery entry ids are 24 hex digits. */
export const OFFICIAL_ID = /^[0-9a-f]{24}$/;

const OfficialWallpaperSchema = z.object({
  id: z.string().regex(OFFICIAL_ID),
  /** The picture's name taken from its file name, e.g. "ztz 96b". */
  title: z.string(),
  pictureUrl: z.string(),
  thumbnailUrl: z.string(),
});
export type OfficialWallpaper = z.output<typeof OfficialWallpaperSchema>;

const ListFileSchema = z.object({
  fetchedAt: z.number(),
  wallpapers: z.array(OfficialWallpaperSchema),
});
type ListFile = z.output<typeof ListFileSchema>;

function folder(): string {
  return artCacheFolder('official');
}

function listPath(): string {
  return join(folder(), 'list.json');
}

let current: readonly OfficialWallpaper[] = [];

/**
 * The newest gallery wallpapers. A stale list is refreshed when the website answers in time;
 * otherwise the cached list is used, reduced to the pictures already downloaded.
 */
export async function listOfficialWallpapers(): Promise<readonly OfficialWallpaper[]> {
  const cached = await readCachedList();
  let list = cached?.wallpapers ?? [];
  let online = cached !== null && Date.now() - cached.fetchedAt < LIST_MAX_AGE_MS;
  if (!online) {
    try {
      list = await fetchGallery();
      await mkdir(folder(), { recursive: true });
      await writeJsonAtomic(listPath(), { fetchedAt: Date.now(), wallpapers: list } satisfies ListFile);
      online = true;
    } catch (error) {
      console.warn('[background-art] the wallpaper gallery is not reachable:', String(error));
    }
  }
  const downloaded = new Set(await downloadedIds());
  current = online ? list : list.filter((wallpaper) => downloaded.has(wallpaper.id));
  await pruneDownloads(new Set(list.map((wallpaper) => wallpaper.id)));
  return current;
}

/** The cached picture (`thumbnail` for the small one), downloaded first when missing; null if unavailable. */
export async function officialWallpaperFile(id: string, thumbnail: boolean): Promise<string | null> {
  const wallpaper = current.find((entry) => entry.id === id);
  if (!wallpaper) return null;
  const path = join(folder(), thumbnail ? `${id}.thumb.jpg` : `${id}.jpg`);
  if (await stat(path).then(() => true, () => false)) return path;
  try {
    const bytes = await download(thumbnail ? wallpaper.thumbnailUrl : wallpaper.pictureUrl, PICTURE_TIMEOUT_MS);
    await mkdir(folder(), { recursive: true });
    await writeFile(`${path}.part`, bytes);
    await rename(`${path}.part`, path);
    return path;
  } catch (error) {
    console.warn('[background-art] downloading a wallpaper failed:', id, String(error));
    return null;
  }
}

async function readCachedList(): Promise<ListFile | null> {
  try {
    const parsed = ListFileSchema.safeParse(await readJsonOr(listPath(), null));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function fetchGallery(): Promise<OfficialWallpaper[]> {
  const found = new Map<string, OfficialWallpaper>();
  for (const page of GALLERY_PAGES) {
    const html = new TextDecoder().decode(await download(page, PAGE_TIMEOUT_MS));
    for (const wallpaper of parseGallery(html)) if (!found.has(wallpaper.id)) found.set(wallpaper.id, wallpaper);
  }
  if (found.size === 0) throw new Error('the gallery pages list no wallpapers');
  return [...found.values()];
}

/** The entries of one gallery page; entries without both picture sizes are skipped. */
export function parseGallery(html: string): OfficialWallpaper[] {
  const wallpapers: OfficialWallpaper[] = [];
  const items = html.split('class="showcase__item').slice(1);
  for (const item of items) {
    const id = /data-identity="([0-9a-f]{24})"/.exec(item)?.[1];
    const thumbnailUrl = /data-src="(https:\/\/[^"]+\/_thumbs\/279x157\/[^"]+\.jpg)"/.exec(item)?.[1];
    // The first link is the 999x562 preview, which also carries "1920x1080_" in its file name.
    const pictureUrl = [...item.matchAll(/href="(https:\/\/[^"]+\/1920x1080_[^"/]+\.jpg)"/g)]
      .map((match) => match[1] ?? '')
      .find((url) => !url.includes('/_thumbs/'));
    if (!id || !thumbnailUrl || !pictureUrl || !onPictureHost(thumbnailUrl) || !onPictureHost(pictureUrl)) continue;
    wallpapers.push({ id, title: titleOf(pictureUrl), pictureUrl, thumbnailUrl });
  }
  return wallpapers;
}

/** "…/1920x1080_ztz_96b_logo_657a….jpg" -> "ztz 96b"; a language suffix after "logo" goes too. */
function titleOf(pictureUrl: string): string {
  const file = pictureUrl.slice(pictureUrl.lastIndexOf('/') + 1);
  return file
    .replace(/^1920x1080_/, '')
    .replace(/_[0-9a-f]{32}\.jpg$/, '')
    .replace(/_logo(?:_[a-z]+)?$/, '')
    .replace(/_/g, ' ');
}

function onPictureHost(url: string): boolean {
  return new URL(url).hostname === PICTURE_HOST;
}

async function download(url: string, timeoutMs: number): Promise<Uint8Array> {
  const response = await net.fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function downloadedIds(): Promise<string[]> {
  const files = await readdir(folder()).catch(() => [] as string[]);
  return files.filter((file) => /^[0-9a-f]{24}\.jpg$/.test(file)).map((file) => file.slice(0, 24));
}

/** Drop downloads that left the list, beyond the KEEP_PICTURES most recently downloaded. */
async function pruneDownloads(listed: ReadonlySet<string>): Promise<void> {
  const unlisted = (await downloadedIds()).filter((id) => !listed.has(id));
  const dated = await Promise.all(unlisted.map(async (id) => ({ id, time: (await stat(join(folder(), `${id}.jpg`))).mtimeMs })));
  dated.sort((a, b) => b.time - a.time);
  for (const { id } of dated.slice(KEEP_PICTURES)) {
    await rm(join(folder(), `${id}.jpg`), { force: true });
    await rm(join(folder(), `${id}.thumb.jpg`), { force: true });
  }
}
