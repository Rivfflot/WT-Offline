/**
 * Dataset: localized vehicle names from lang.vromfs.bin lang/units.csv.
 *
 * Used by the local web store and generated inventory coupon definitions so players see the
 * game's own English and Chinese vehicle names without shipping game text with the service.
 */
import type { Dataset } from './dataset.ts';

const UNITS_CSV = 'lang/units.csv';

export interface LocalizedText {
  readonly en: string;
  readonly zh: string;
}

export type UnitNamesMap = Readonly<Record<string, LocalizedText>>;

export const unitNames: Dataset<UnitNamesMap> = {
  id: 'unit-names',
  version: 1,
  extract: (source) => {
    const csv = source.readText('lang.vromfs.bin', UNITS_CSV);
    const lines = csv.split(/\r?\n/);
    const header = parseCsvRow(lines[0] ?? '');
    const enCol = Math.max(1, header.indexOf('<English>'));
    const zhCol = header.indexOf('<Chinese>');
    const hzhCol = header.indexOf('<HChinese>');

    const shopNames = new Map<string, LocalizedText>();
    const fullNames = new Map<string, LocalizedText>();
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i]!;
      if (!line.startsWith('"')) continue;
      const firstSemi = line.indexOf(';');
      if (firstSemi <= 2) continue;
      const key = line.slice(1, firstSemi - 1);
      const isShop = key.endsWith('_shop');
      const isFull = !isShop && key.endsWith('_0');
      if (!isShop && !isFull) continue;

      const cols = parseCsvRow(line);
      const en = cleanText(cols[enCol] ?? '');
      if (!en) continue;
      const zh = cleanText((hzhCol >= 0 ? cols[hzhCol] : '') || (zhCol >= 0 ? cols[zhCol] : '') || en);
      const unitId = key.slice(0, isShop ? -5 : -2);
      if (isShop) shopNames.set(unitId, { en, zh });
      else fullNames.set(unitId, { en, zh });
    }

    const result: Record<string, LocalizedText> = {};
    for (const [unitId, text] of fullNames) result[unitId] = text;
    for (const [unitId, text] of shopNames) result[unitId] = text;
    return result;
  },
};

function parseCsvRow(line: string): string[] {
  const fields: string[] = [];
  let i = 0;
  while (i < line.length) {
    if (line[i] === '"') {
      i++;
      let value = '';
      while (i < line.length) {
        if (line[i] === '"') {
          if (line[i + 1] === '"') {
            value += '"';
            i += 2;
          } else {
            i++;
            break;
          }
        } else {
          value += line[i]!;
          i++;
        }
      }
      fields.push(value);
      if (line[i] === ';') i++;
    } else {
      const next = line.indexOf(';', i);
      if (next < 0) {
        fields.push(line.slice(i));
        break;
      }
      fields.push(line.slice(i, next));
      i = next + 1;
    }
  }
  return fields;
}

function cleanText(raw: string): string {
  // Strip zero-width word-break spaces Gaijin inserts into CJK localization strings.
  return raw.replace(/\u200b/g, '').trim();
}
