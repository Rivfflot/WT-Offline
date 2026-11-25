/**
 * Dataset: the game's own names for countries and vehicle types, from lang.vromfs.bin
 * lang/menu.csv, for the local web pages:
 *   country_usa, country_germany, ...              country names
 *   mainmenu/type_aircraft, mainmenu/type_tank, ...  vehicle type names
 */
import type { Dataset } from './dataset.ts';
import { parseLocalizedCsvMap, type LocalizedCsvText } from './lang-csv.ts';

const MENU_CSV = 'lang/menu.csv';
const KEY_PREFIXES = ['country_', 'mainmenu/type_'];

export type UiLabels = Readonly<Record<string, LocalizedCsvText>>;

export const uiLabels: Dataset<UiLabels> = {
  id: 'ui-labels',
  version: 1,
  extract: (source) => {
    const labels: Record<string, LocalizedCsvText> = {};
    for (const [key, text] of parseLocalizedCsvMap(source.readText('lang.vromfs.bin', MENU_CSV))) {
      if (KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) labels[key] = text;
    }
    return labels;
  },
};
