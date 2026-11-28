import { useEffect, useMemo, useState } from 'react';
import type { BackgroundPicture } from '@shared/schemas/background.ts';
import type { Settings } from '@shared/schemas/settings.ts';
import { ipcInvoke } from '../ipc.ts';

/**
 * The background pictures available and the one to show. The list is read again when the copy
 * changes (an installation) or when the website wallpapers are turned on or off. With the random
 * choice, one picture is drawn per list, so it stays the same until the launcher starts again.
 */
export function useBackgrounds(copyPath: string | null, settings: Settings, onError: (error: unknown) => void) {
  const [pictures, setPictures] = useState<BackgroundPicture[]>([]);
  const [randomKey, setRandomKey] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    ipcInvoke('app:listBackgrounds')
      .then((list) => {
        if (!current) return;
        setPictures(list);
        setRandomKey(list[Math.floor(Math.random() * list.length)]?.key ?? null);
      })
      .catch((error: unknown) => current && onError(error));
    return () => {
      current = false;
    };
  }, [copyPath, settings.officialWallpapers, onError]);

  const shown = useMemo(
    () => pictures.find((picture) => picture.key === settings.background) ?? pictures.find((picture) => picture.key === randomKey) ?? null,
    [pictures, settings.background, randomKey],
  );

  return { pictures, shown };
}

/** The picture next to `current` in the list (`step` 1 or -1), wrapping around. */
export function neighbourPicture(pictures: readonly BackgroundPicture[], current: BackgroundPicture | null, step: number): BackgroundPicture | null {
  if (pictures.length === 0) return null;
  const index = current ? pictures.findIndex((picture) => picture.key === current.key) : -1;
  return pictures[(index + step + pictures.length) % pictures.length] ?? null;
}
