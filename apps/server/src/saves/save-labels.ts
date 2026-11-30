import { DatasetCache } from '../game-data/datasets/dataset-cache.ts';
import type { Dataset } from '../game-data/datasets/dataset.ts';
import { parseLocalizedCsvMap, type LocalizedCsvText } from '../game-data/datasets/lang-csv.ts';
import { GameFiles } from '../game-data/game-files.ts';

const LANGUAGE_PACK = 'lang.vromfs.bin';
const UNIT_FILE = 'lang/units.csv';
const MISSION_FILES = ['lang/missions_versus.csv', 'lang/missions_locations.csv', 'lang/missions_single.csv'] as const;
const UNIT_SHOP_SUFFIX = '_shop';
/** Gaijin uses control-picture and private-use code points for in-game nation flag glyphs. */
const GAME_FONT_GLYPHS = /[\u2400-\u243f\ue000-\uf8ff]/g;

export interface SaveLabels {
  readonly units: Readonly<Record<string, LocalizedCsvText>>;
  readonly missions: Readonly<Record<string, LocalizedCsvText>>;
}

const EMPTY_LABELS: SaveLabels = { units: {}, missions: {} };

const saveLabelsDataset: Dataset<SaveLabels> = {
  id: 'save-labels',
  version: 1,
  extract: (source) => {
    const available = new Set(source.listFiles(LANGUAGE_PACK));
    const units: Record<string, LocalizedCsvText> = {};
    if (available.has(UNIT_FILE)) {
      for (const [key, text] of parseLocalizedCsvMap(source.readText(LANGUAGE_PACK, UNIT_FILE))) {
        if (!key.endsWith(UNIT_SHOP_SUFFIX)) continue;
        const unitId = key.slice(0, -UNIT_SHOP_SUFFIX.length);
        if (!unitId) continue;
        units[unitId] = stripGlyphs(text, unitId);
      }
    }

    const missions: Record<string, LocalizedCsvText> = {};
    for (const file of MISSION_FILES) {
      if (!available.has(file)) continue;
      for (const [key, text] of parseLocalizedCsvMap(source.readText(LANGUAGE_PACK, file))) {
        if (!(key in missions)) missions[key] = stripGlyphs(text, key);
      }
    }

    return { units, missions };
  },
};

export function loadSaveLabels(dataFolder: string, gameFolder: string | undefined): SaveLabels {
  if (!gameFolder) return EMPTY_LABELS;
  try {
    return new DatasetCache(dataFolder, new GameFiles(gameFolder), () => {}).load(saveLabelsDataset);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return EMPTY_LABELS;
    throw error;
  }
}

export function localizeVehicleName(unitId: string, labels: SaveLabels): LocalizedCsvText {
  return labels.units[unitId] ?? { en: unitId, zh: unitId };
}

export function localizeMissionName(raw: string, labels: SaveLabels): LocalizedCsvText {
  if (!raw) return { en: '', zh: '' };
  const exact = lookupMission(raw, labels);
  if (exact) return exact;

  const parts = raw.split(';').map((part) => part.trim()).filter(Boolean);
  if (parts.length <= 1) return { en: raw, zh: raw };

  const resolved = parts.map((part) => lookupMission(part, labels) ?? { en: part, zh: part });
  return {
    en: joinMissionParts(resolved.map(({ en }) => en), false),
    zh: joinMissionParts(resolved.map(({ zh }) => zh), true),
  };
}

function lookupMission(key: string, labels: SaveLabels): LocalizedCsvText | undefined {
  return labels.missions[key]
    ?? (key.startsWith('missions/') ? labels.missions[key.slice('missions/'.length)] : labels.missions[`missions/${key}`]);
}

function joinMissionParts(parts: readonly string[], cjk: boolean): string {
  let result = '';
  for (const part of parts) {
    if (!part) continue;
    if (!result) {
      result = part;
    } else if (cjk && (result.endsWith('】') || result.endsWith(']') || part.startsWith('【'))) {
      result += part;
    } else {
      result += ` ${part}`;
    }
  }
  return result;
}

function stripGlyphs(text: LocalizedCsvText, fallback: string): LocalizedCsvText {
  const en = text.en.replace(GAME_FONT_GLYPHS, '').trim() || fallback;
  const zh = text.zh.replace(GAME_FONT_GLYPHS, '').trim() || en;
  return { en, zh };
}
