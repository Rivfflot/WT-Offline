/** Typed content of tuning/redeem-codes.jsonc (implementation notes; local verification). */
import type { TuningReader } from '../tuning/tuning-reader.ts';

export interface PatternCodeTuning {
  readonly prefixes: readonly string[];
  readonly max: number;
  readonly examples: readonly string[];
}

/** What a code grants; every amount is 0 or more. */
export interface CodeReward {
  readonly premiumDays: number;
  readonly goldenEagles: number;
  readonly silverLions: number;
  /** GJN in hundredths. */
  readonly gjnCents: number;
}

export interface RedeemTuning {
  readonly premiumDays: PatternCodeTuning;
  readonly gjn: PatternCodeTuning;
  /** Upper-case code -> reward; each can be used once per save. */
  readonly fixedCodes: ReadonlyMap<string, CodeReward>;
}

export function readRedeemTuning(file: TuningReader): RedeemTuning {
  const premium = file.object('premiumDays');
  const gjn = file.object('gjn');
  return {
    premiumDays: { prefixes: upper(premium.stringList('prefixes')), max: premium.int('maxDays', { min: 1 }), examples: premium.stringList('examples') },
    gjn: { prefixes: upper(gjn.stringList('prefixes')), max: gjn.int('maxAmount', { min: 1 }), examples: gjn.stringList('examples') },
    fixedCodes: new Map([...file.table('fixedCodes', readReward)].map(([code, reward]) => [code.toUpperCase(), reward])),
  };
}

function readReward(entry: TuningReader): CodeReward {
  const amount = (key: string) => (entry.has(key) ? entry.int(key, { min: 0 }) : 0);
  return {
    premiumDays: amount('premiumDays'),
    goldenEagles: amount('goldenEagles'),
    silverLions: amount('silverLions'),
    gjnCents: entry.has('gjn') ? entry.money('gjn', { min: 0 }) : 0,
  };
}

function upper(values: readonly string[]): string[] {
  return values.map((value) => value.toUpperCase());
}
