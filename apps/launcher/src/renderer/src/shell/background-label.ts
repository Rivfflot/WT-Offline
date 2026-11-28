import type { TFunction } from 'i18next';
import type { BackgroundPicture } from '@shared/schemas/background.ts';

/** "Website · ztz 96b" for a wallpaper, the nation for a picture of the game copy. */
export function backgroundLabel(t: TFunction, picture: BackgroundPicture): string {
  if (picture.source === 'official') return t('background.officialItem', { name: picture.label });
  return t(`background.nations.${picture.label}`, { defaultValue: picture.label });
}
