import { DatasetCache } from '../game-data/datasets/dataset-cache.ts';
import type { Dataset } from '../game-data/datasets/dataset.ts';
import { parseLocalizedCsvMap, type LocalizedCsvText } from '../game-data/datasets/lang-csv.ts';
import { GameFiles } from '../game-data/game-files.ts';
import { stringField } from '../profile/blk-fields.ts';
import { DEFAULT_PILOT_ICON } from '../profile/profile-appearance.ts';
import type { SaveLocation } from './save-editor.ts';

const IMAGE_PACK = 'ui/images.vromfs.bin';
const LANGUAGE_PACK = 'lang.vromfs.bin';
const AVATAR_IMAGE = /^images\/avatars\/(cardicon_[a-z0-9_]+)\.avif$/;
const LABEL_FILES = ['lang/menu_options.csv', 'lang/unlocks_achievements.csv'];

interface AvatarImage {
  readonly name: LocalizedCsvText;
  readonly image: string;
}

type AvatarImages = Readonly<Record<string, AvatarImage>>;

const saveAvatarImages: Dataset<AvatarImages> = {
  id: 'save-avatar-images',
  version: 1,
  extract: (source) => {
    const paths = source.listFiles(IMAGE_PACK);
    const unlocks = source.readBlk('char.vromfs.bin', 'config/unlocks.blk');
    const ids = new Set(unlocks.blocks
      .filter((entry) => stringField(entry, 'type') === 'pilot')
      .map((entry) => stringField(entry, 'id')));
    ids.add(DEFAULT_PILOT_ICON);

    const labels = new Map<string, LocalizedCsvText>();
    const languagePaths = source.listFiles(LANGUAGE_PACK);
    for (const file of LABEL_FILES) {
      if (!languagePaths.includes(file)) continue;
      for (const [key, text] of parseLocalizedCsvMap(source.readText(LANGUAGE_PACK, file))) {
        labels.set(key, text);
      }
    }

    const result: Record<string, AvatarImage> = {};
    for (const path of paths) {
      const id = AVATAR_IMAGE.exec(path)?.[1];
      if (!id || !ids.has(id)) continue;
      const fallback = id.slice('cardicon_'.length).replaceAll('_', ' ');
      const name = labels.get(`pilotIcons/${id}`) ?? labels.get(`${id}/name`) ??
        labels.get(`${id}/desc`) ?? { en: fallback, zh: fallback };
      const image = Buffer.from(source.readBytes(IMAGE_PACK, path)).toString('base64');
      result[id] = { name, image };
    }
    return result;
  },
};

export function listSaveAvatars(location: SaveLocation) {
  return Object.entries(loadImages(location)).map(([id, { name }]) => ({ id, name }));
}

export function readSaveAvatar(location: SaveLocation, id: string): string | null {
  return loadImages(location)[id]?.image ?? null;
}

function loadImages(location: SaveLocation): AvatarImages {
  const files = new GameFiles(location.gameFolder);
  try {
    return new DatasetCache(location.dataFolder, files, () => {}).load(saveAvatarImages);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw error;
  }
}
