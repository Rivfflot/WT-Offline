import type { BackgroundPicture } from '@shared/schemas/background.ts';
import { gameArtUrl, officialWallpaperUrl } from './art-protocol.ts';
import { listGameArt } from './game-art.ts';
import { listOfficialWallpapers } from './official-wallpapers.ts';

/**
 * Every background picture the window may show: the website's wallpapers (when the player allows
 * fetching them) and the pictures of the installed game copy. Empty when neither is available;
 * the window then draws its own background.
 */
export async function listBackgroundPictures(copyPath: string | null, officialWallpapers: boolean): Promise<BackgroundPicture[]> {
  const [official, game] = await Promise.all([
    officialWallpapers ? listOfficialWallpapers() : Promise.resolve([]),
    copyPath ? listGameArt(copyPath) : Promise.resolve([]),
  ]);
  return [
    ...official.map((wallpaper) => ({
      key: `official:${wallpaper.id}`,
      source: 'official' as const,
      label: wallpaper.title,
      url: officialWallpaperUrl(wallpaper.id, false),
      thumbnailUrl: officialWallpaperUrl(wallpaper.id, true),
    })),
    ...game.map((name) => ({
      key: `game:${name}`,
      source: 'game' as const,
      label: name,
      url: gameArtUrl(name),
      thumbnailUrl: gameArtUrl(name),
    })),
  ];
}
