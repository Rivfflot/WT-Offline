import { z } from 'zod';
import { LANGUAGE_CHOICES } from '../languages.ts';
import { BACKGROUND_RANDOM, BackgroundChoiceSchema } from './background.ts';

const LanguageChoiceSchema = z.enum(LANGUAGE_CHOICES);
const WindowCloseSchema = z.enum(['quit', 'tray']);
const AfterGameStartsSchema = z.enum(['minimize', 'keep']);
const LabPathSchema = z.string().min(1).nullable();

/** The launcher's own settings (not the game's, not the local service's tuning). */
export const SettingsSchema = z.object({
  language: LanguageChoiceSchema.default('system'),
  /** A new picture on every start, or one picture by its key (schemas/background.ts). */
  background: BackgroundChoiceSchema.default(BACKGROUND_RANDOM),
  /** Fetch wallpapers from the game website's public gallery. */
  officialWallpapers: z.boolean().default(true),
  /** Ask GitHub for a newer adaptation pack when the launcher starts. */
  checkPatchPacksOnStart: z.boolean().default(true),
  windowClose: WindowCloseSchema.default('quit'),
  afterGameStarts: AfterGameStartsSchema.default('minimize'),
  autoSaveBackups: z.boolean().default(true),
  developerMode: z.boolean().default(true),
  labStockPath: LabPathSchema.default(null),
  labDataPath: LabPathSchema.default(null),
});

export type Settings = z.output<typeof SettingsSchema>;

/** A change to some settings; the merged result is validated again before it is saved. */
export const SettingsPatchSchema = z.object({
  language: LanguageChoiceSchema.optional(),
  background: BackgroundChoiceSchema.optional(),
  officialWallpapers: z.boolean().optional(),
  checkPatchPacksOnStart: z.boolean().optional(),
  windowClose: WindowCloseSchema.optional(),
  afterGameStarts: AfterGameStartsSchema.optional(),
  autoSaveBackups: z.boolean().optional(),
  developerMode: z.boolean().optional(),
  labStockPath: LabPathSchema.optional(),
  labDataPath: LabPathSchema.optional(),
});

export type SettingsPatch = z.output<typeof SettingsPatchSchema>;

export function defaultSettings(): Settings {
  return SettingsSchema.parse({});
}
