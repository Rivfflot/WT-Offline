import { z } from 'zod';

/** What the launcher found in a folder the player chose as their War Thunder installation. */
export const GameFolderInspectionSchema = z.object({
  path: z.string(),
  /** Files a game folder must have that this one lacks; empty for a game folder. */
  missingFiles: z.array(z.string()),
  /** The file version of win64/aces.exe, or null when it has none or is missing. */
  version: z.string().nullable(),
  /** The versions every patch was verified on; a different version is pointed out, not refused. */
  verifiedVersions: z.array(z.string()),
  /** The folder lies in a Steam library: installing into it needs the player's confirmation. */
  inSteamLibrary: z.boolean(),
});
export type GameFolderInspection = z.output<typeof GameFolderInspectionSchema>;

/** Why a folder cannot hold the game copy. */
export const TARGET_PROBLEMS = [
  /** The folder holds files already (a copy needs an empty or a new folder). */
  'not_empty',
  /** The folder is the stock installation, lies inside it, or contains it. */
  'overlaps_stock',
  /** The path names a file, not a folder. */
  'not_a_folder',
] as const;

export const TargetFolderInspectionSchema = z.object({
  path: z.string(),
  problem: z.enum(TARGET_PROBLEMS).nullable(),
  inSteamLibrary: z.boolean(),
  /** Bytes free on the drive the folder is on; null when the drive cannot be read. */
  freeBytes: z.number().nullable(),
  /** Whether the folder is on the same drive as the stock installation. */
  sameDriveAsStock: z.boolean(),
});
export type TargetFolderInspection = z.output<typeof TargetFolderInspectionSchema>;

export const FolderSizeSchema = z.object({
  bytes: z.number(),
  files: z.number(),
});
export type FolderSize = z.output<typeof FolderSizeSchema>;
