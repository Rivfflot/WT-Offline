import type { TFunction } from 'i18next';
import type { BackgroundPicture } from '@shared/schemas/background.ts';

/** Uses the website label for wallpapers and the nation name for local game art. */
export function backgroundLabel(t: TFunction, picture: BackgroundPicture): string {
  if (picture.source === 'official') return t('background.officialItem', { name: picture.label });
  return t(`background.nations.${picture.label}`, { defaultValue: picture.label });
}
