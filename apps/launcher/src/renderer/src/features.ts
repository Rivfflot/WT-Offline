import type { TFunction } from 'i18next';

/**
 * The player-facing name of a feature tag from a patch definition (a feature inventory row such
 * as "K-侦察"). Tags without a translation are shown as they are.
 */
export function featureName(t: TFunction, tag: string): string {
  // Tags hold spaces and slashes but never the key separator, so they work as keys as they are.
  return t(`features.${tag}`, { defaultValue: tag });
}
