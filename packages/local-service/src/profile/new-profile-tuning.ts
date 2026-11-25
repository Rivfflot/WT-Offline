/** Typed content of tuning/new-profile.jsonc: a new save's starting money (local verification). */
import type { TuningReader } from '../tuning/tuning-reader.ts';
import type { Balance } from './profile-currency.ts';

export interface NewProfileTuning {
  readonly startingBalance: Balance;
}

export function readNewProfileTuning(file: TuningReader): NewProfileTuning {
  return {
    startingBalance: {
      silverLions: file.int('silverLions', { min: 0 }),
      goldenEagles: file.int('goldenEagles', { min: 0, max: 0x7fffffff }),
      gjnCents: file.money('gjn', { min: 0 }),
    },
  };
}
