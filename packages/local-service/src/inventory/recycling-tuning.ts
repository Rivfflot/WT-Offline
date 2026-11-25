/** Typed content of tuning/recycling.jsonc. */
import type { LocalizedText } from '../game-data/datasets/unit-names.ts';
import { TuningError, type TuningReader } from '../tuning/tuning-reader.ts';

export interface RecyclingTuning {
  readonly partNames: ReadonlyMap<number, LocalizedText>;
  readonly partsPerItem: number;
  readonly itemsPerPart: number;
  readonly piecesPerItem: ReadonlyMap<string, number>;
  readonly fallbackParts: readonly number[];
}

export function readRecyclingTuning(file: TuningReader): RecyclingTuning {
  const pieces = file.object('piecesPerItem');
  const names = file.table('partNames', (entry) => ({ zh: entry.string('zh'), en: entry.string('en') }));
  return {
    partNames: new Map([...names].map(([id, name]) => [partId(id), name])),
    partsPerItem: file.int('partsPerItem', { min: 1 }),
    itemsPerPart: file.int('itemsPerPart', { min: 1 }),
    piecesPerItem: new Map(pieces.keys().map((item) => [item, pieces.int(item, { min: 1 })])),
    fallbackParts: file.intList('fallbackParts', { min: 1 }),
  };
}

function partId(text: string): number {
  const id = Number(text);
  if (!Number.isSafeInteger(id) || id <= 0) throw new TuningError(`tuning file recycling.jsonc: partNames key "${text}" must be a part number`);
  return id;
}
