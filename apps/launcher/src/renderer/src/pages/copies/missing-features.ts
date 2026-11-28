import type { InstallRecord } from '@shared/schemas/install.ts';

/** The feature tags a copy lacks because their patches did not apply when it was installed, each once. */
export function missingFeatures(record: InstallRecord): string[] {
  return [...new Set(record.unavailablePatches.flatMap((patch) => patch.features))];
}
