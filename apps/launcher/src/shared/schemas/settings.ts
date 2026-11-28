import { z } from 'zod';
import { LANGUAGE_CHOICES } from '../languages.ts';
import { BACKGROUND_RANDOM, BackgroundChoiceSchema } from './background.ts';

const LanguageChoiceSchema = z.enum(LANGUAGE_CHOICES);

/** The launcher's own settings (not the game's, not the local service's tuning). */
export const SettingsSchema = z.object({
  language: LanguageChoiceSchema.default('system'),
  /** A new picture on every start, or one picture by its key (schemas/background.ts). */
  background: BackgroundChoiceSchema.default(BACKGROUND_RANDOM),
  /** Fetch wallpapers from the game website's public gallery. */
  officialWallpapers: z.boolean().default(true),
});

export type Settings = z.output<typeof SettingsSchema>;

/** A change to some settings; the merged result is validated again before it is saved. */
export const SettingsPatchSchema = z.object({
  language: LanguageChoiceSchema.optional(),
  background: BackgroundChoiceSchema.optional(),
  officialWallpapers: z.boolean().optional(),
});

export type SettingsPatch = z.output<typeof SettingsPatchSchema>;

export function defaultSettings(): Settings {
  return SettingsSchema.parse({});
}
