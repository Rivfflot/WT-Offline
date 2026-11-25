/**
 * Dataset: the game's own names for countries and vehicle types, from lang.vromfs.bin
 *:
 *   lang/_common_languages.csv: country_usa, country_germany, ...      country names
 *   lang/menu.csv:              mainmenu/type_aircraft, type_tank, ... vehicle type names
 */
import type { Dataset } from './dataset.ts';
import { parseLocalizedCsvMap, type LocalizedCsvText } from './lang-csv.ts';

const LABEL_FILES = ['lang/_common_languages.csv', 'lang/menu.csv'] as const;
const KEY_PREFIXES = ['country_', 'mainmenu/type_'];

export type UiLabels = Readonly<Record<string, LocalizedCsvText>>;

export const uiLabels: Dataset<UiLabels> = {
  id: 'ui-labels',
  version: 2,
  extract: (source) => {
    const labels: Record<string, LocalizedCsvText> = {};
    for (const file of LABEL_FILES) {
      for (const [key, text] of parseLocalizedCsvMap(source.readText('lang.vromfs.bin', file))) {
        if (KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) labels[key] = text;
      }
    }
    return labels;
  },
};
