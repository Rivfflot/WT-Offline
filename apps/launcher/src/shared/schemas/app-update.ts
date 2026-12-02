import { z } from 'zod';

const STABLE_VERSION = /^(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})$/;
export const AppReleaseVersionSchema = z.string().regex(STABLE_VERSION);
export const MAX_INSTALLER_BYTES = 2 ** 31 - 1;

export function launcherReleaseFiles(version: string) {
  const base = `wtoffline-launcher-${AppReleaseVersionSchema.parse(version)}-win-x64`;
  return { installer: `${base}.exe`, manifest: `${base}.manifest.json`, signature: `${base}.manifest.json.sig` };
}

export function portableLauncherReleaseFiles(version: string) {
  const base = `wtoffline-launcher-${AppReleaseVersionSchema.parse(version)}-win-x64-portable`;
  return { archive: `${base}.zip`, manifest: `${base}.manifest.json`, signature: `${base}.manifest.json.sig` };
}

export const LauncherReleaseManifest = z.strictObject({
  kind: z.literal('wto-launcher-release'),
  format: z.literal(1),
  version: AppReleaseVersionSchema,
  platform: z.literal('win32-x64'),
  size: z.number().int().positive().max(MAX_INSTALLER_BYTES),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
export type LauncherReleaseManifest = z.output<typeof LauncherReleaseManifest>;

export const PortableReleaseManifest = z.strictObject({
  kind: z.literal('wto-launcher-portable-release'),
  format: z.literal(1),
  version: AppReleaseVersionSchema,
  platform: z.literal('win32-x64'),
  size: z.number().int().positive().max(MAX_INSTALLER_BYTES),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
export type PortableReleaseManifest = z.output<typeof PortableReleaseManifest>;

const AppUpdateReleaseSchema = z.object({
  version: AppReleaseVersionSchema,
  size: z.number().int().positive().max(MAX_INSTALLER_BYTES),
  notes: z.string(),
});
const AppUpdateProblemSchema = z.enum(['network', 'contents', 'signature', 'no_signing_key', 'page_limit']);

export const AppUpdateCheckSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('current') }),
  z.object({ status: z.literal('available'), release: AppUpdateReleaseSchema, ready: z.boolean() }),
  z.object({ status: z.literal('failed'), problem: AppUpdateProblemSchema }),
]);
export type AppUpdateCheck = z.output<typeof AppUpdateCheckSchema>;

export const AppUpdateProgressSchema = z.object({
  received: z.number().int().nonnegative(),
  total: z.number().int().positive(),
});
export type AppUpdateProgress = z.output<typeof AppUpdateProgressSchema>;
