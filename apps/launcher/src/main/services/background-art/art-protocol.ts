import { pathToFileURL } from 'node:url';
import { net, protocol } from 'electron';
import { gameArtFile } from './game-art.ts';
import { officialWallpaperFile } from './official-wallpapers.ts';

/**
 * wto-art://: the cached background pictures. A custom scheme because the window loads from the
 * development server or from a file, and neither may read the user data folder.
 *
 *   wto-art://game/<name>.jpg           a picture from the game copy
 *   wto-art://official/<id>.jpg         a wallpaper from the website gallery
 *   wto-art://official/<id>.thumb.jpg   its thumbnail
 */

export const ART_SCHEME = 'wto-art';

/** Before the app is ready. */
export function registerArtScheme(): void {
  protocol.registerSchemesAsPrivileged([{ scheme: ART_SCHEME, privileges: { standard: true, secure: true } }]);
}

/** After the app is ready. */
export function handleArtProtocol(): void {
  protocol.handle(ART_SCHEME, async (request) => {
    const url = new URL(request.url);
    const file = await resolve(url.hostname, url.pathname);
    if (!file) return new Response(null, { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

async function resolve(source: string, path: string): Promise<string | null> {
  if (source === 'game') {
    const name = /^\/([a-z]+)\.jpg$/.exec(path)?.[1];
    return name ? gameArtFile(name) : null;
  }
  if (source === 'official') {
    const match = /^\/([0-9a-f]{24})(\.thumb)?\.jpg$/.exec(path);
    return match?.[1] ? officialWallpaperFile(match[1], match[2] !== undefined) : null;
  }
  return null;
}

export function gameArtUrl(name: string): string {
  return `${ART_SCHEME}://game/${name}.jpg`;
}

export function officialWallpaperUrl(id: string, thumbnail: boolean): string {
  return `${ART_SCHEME}://official/${id}${thumbnail ? '.thumb' : ''}.jpg`;
}
