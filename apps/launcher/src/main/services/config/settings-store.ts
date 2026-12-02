import { rename } from 'node:fs/promises';
import { join } from 'node:path';
import { app } from 'electron';
import { AppError } from '@shared/errors.ts';
import { defaultSettings, SettingsSchema, type Settings, type SettingsPatch } from '@shared/schemas/settings.ts';
import { readJsonOr, writeJsonAtomic } from '../../util/atomic-json.ts';
import { setLauncherLoggingEnabled } from '../diagnostics/launcher-log.ts';

/**
 * The launcher's settings file, `<user data>/settings.json`. Read once and cached; every change is
 * validated as a whole and written before it is reported back.
 */

let cached: Settings | null = null;
let pending: Promise<void> = Promise.resolve();

function settingsPath(): string {
  return join(app.getPath('userData'), 'settings.json');
}

export async function getSettings(): Promise<Settings> {
  if (cached) return cached;
  const path = settingsPath();
  let raw: unknown = {};
  try {
    raw = await readJsonOr(path, {});
  } catch (error) {
    console.warn('[settings] settings.json is unreadable:', error);
  }
  const parsed = SettingsSchema.safeParse(raw);
  if (!parsed.success) {
    console.warn('[settings] settings.json did not validate; starting from defaults:', parsed.error.issues);
    // Keep the player's file beside the new one instead of overwriting it on the next save.
    await rename(path, `${path}.unreadable-${Date.now()}`).catch(() => undefined);
  }
  cached = parsed.success ? parsed.data : defaultSettings();
  return cached;
}

export function updateSettings(patch: SettingsPatch): Promise<Settings> {
  const operation = pending.then(async () => {
    const current = await getSettings();
    const merged = SettingsSchema.parse({ ...current, ...definedFields(patch) });
    try {
      await writeJsonAtomic(settingsPath(), merged);
    } catch (error) {
      console.error('[settings] write failed:', error);
      throw new AppError('settings_write_failed');
    }
    cached = merged;
    setLauncherLoggingEnabled(merged.loggingEnabled);
    return merged;
  });
  pending = operation.then(() => undefined, () => undefined);
  return operation;
}

/** The patch without the fields it leaves out, so they do not overwrite current values. */
function definedFields(patch: SettingsPatch): Partial<Settings> {
  return Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)) as Partial<Settings>;
}
