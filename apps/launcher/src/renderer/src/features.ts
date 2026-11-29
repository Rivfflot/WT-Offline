import type { TFunction } from 'i18next';

/**
 * Resolves the display name of a patch feature tag. An untranslated tag serves as its own label.
 */
export function featureName(t: TFunction, tag: string): string {
  // Tags hold spaces and slashes but never the key separator, so they work as keys as they are.
  return t(`features.${tag}`, { defaultValue: tag });
}
