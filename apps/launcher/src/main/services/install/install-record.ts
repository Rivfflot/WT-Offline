import { join } from 'node:path';
import { app } from 'electron';
import { InstallRecordSchema, type InstallRecord } from '@shared/schemas/install.ts';
import { readJsonOr, writeJsonAtomic } from '../../util/atomic-json.ts';

/** The installed game copy, `<user data>/install.json`; null before the first installation. */

function recordPath(): string {
  return join(app.getPath('userData'), 'install.json');
}

export async function readInstallRecord(): Promise<InstallRecord | null> {
  let raw: unknown;
  try {
    raw = await readJsonOr(recordPath(), null);
  } catch (error) {
    console.warn('[install] install.json is unreadable:', error);
    return null;
  }
  if (raw === null) return null;
  const parsed = InstallRecordSchema.safeParse(raw);
  if (!parsed.success) {
    console.warn('[install] install.json did not validate:', parsed.error.issues);
    return null;
  }
  return parsed.data;
}

export async function writeInstallRecord(record: InstallRecord): Promise<void> {
  await writeJsonAtomic(recordPath(), InstallRecordSchema.parse(record));
}

/** The data folder offered when the player does not choose one. */
export function defaultDataPath(): string {
  return join(app.getPath('userData'), 'data');
}
