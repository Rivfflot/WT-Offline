/**
 * Version records: one file per game build the patches were checked on, under patches/versions/
 * (`<game version>.jsonc`). A record says which variant of every patch applies to that build and
 * where, and which patches are unavailable on it. The developer writes it with
 * scripts/record-game-version.ts once the build has been checked, and commits it after the
 * build was played in the game, so a record is what makes a game version "adapted".
 *
 * Patch definitions themselves carry no version list: a patch that keeps applying unchanged on a
 * new build needs no edit, only the new record names it.
 */
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { asObject, DefinitionError, loadPatches, PeImage, planPatches, readJsonObject, requiredString } from '@wto/exepatch';
import { executableVersion } from './game-version.ts';
import { rebuildGuiPack } from './gui-pack.ts';
import { localEndpoint } from './network/local-endpoint.ts';

const RECORD_SUFFIX = '.jsonc';
/** Any port: the record only says whether each GUI edit matches, not what it writes. */
const CHECK_PORT = 47115;

export interface VersionRecord {
  readonly gameVersion: string;
  readonly executableSha256: string;
  readonly guiPackSha256: string;
  /** Patch id -> the variant that applies and the RVA it writes at. */
  readonly exePatches: Readonly<Record<string, { readonly variant: string; readonly rva: string }>>;
  /** Patch id -> the variant that applies. */
  readonly guiPatches: Readonly<Record<string, { readonly variant: string }>>;
  /** Patch id -> why it is unavailable on this build. */
  readonly unavailable: Readonly<Record<string, string>>;
}

export interface RecordInputs {
  readonly executable: Uint8Array;
  readonly guiPack: Uint8Array;
  readonly exePatches: string;
  readonly guiPatches: string;
}

/** Check every patch against the stock files of one build. */
export function checkGameBuild(inputs: RecordInputs): VersionRecord {
  const gameVersion = executableVersion(inputs.executable);
  if (!gameVersion) throw new DefinitionError('the executable has no version resource');
  const exePlan = planPatches(new PeImage(inputs.executable), loadPatches(inputs.exePatches));
  const gui = rebuildGuiPack(inputs.guiPack, localEndpoint(CHECK_PORT), inputs.guiPatches);
  return {
    gameVersion,
    executableSha256: sha256(inputs.executable),
    guiPackSha256: sha256(inputs.guiPack),
    exePatches: Object.fromEntries(exePlan.writes.map((write) => [write.patchId, { variant: write.variant, rva: `0x${write.rva.toString(16)}` }])),
    guiPatches: Object.fromEntries(gui.applied.map((item) => [item.patch.id, { variant: item.variant.writtenFor }])),
    unavailable: Object.fromEntries([...exePlan.failures, ...gui.failures].map((failure) => [failure.patchId, failure.reason])),
  };
}

export function formatVersionRecord(record: VersionRecord): string {
  const body = {
    game_version: record.gameVersion,
    executable_sha256: record.executableSha256,
    gui_pack_sha256: record.guiPackSha256,
    exe_patches: record.exePatches,
    gui_patches: record.guiPatches,
    unavailable: record.unavailable,
  };
  return `// Patch check results for this game build; written by scripts/record-game-version.ts.\n${JSON.stringify(body, null, 2)}\n`;
}

export function recordFileName(gameVersion: string): string {
  return `${gameVersion}${RECORD_SUFFIX}`;
}

/** Every record in `folder`, sorted by game version. */
export function loadVersionRecords(folder: string): VersionRecord[] {
  return readdirSync(folder)
    .filter((name) => name.endsWith(RECORD_SUFFIX))
    .map((name) => readRecord(join(folder, name)))
    .sort((left, right) => compareVersions(left.gameVersion, right.gameVersion));
}

/** The game versions that have a record. */
export function recordedGameVersions(folder: string): string[] {
  return loadVersionRecords(folder).map((record) => record.gameVersion);
}

function readRecord(path: string): VersionRecord {
  const raw = readJsonObject(path);
  const gameVersion = requiredString(raw.game_version, `${path} game_version`);
  if (!path.endsWith(recordFileName(gameVersion))) throw new DefinitionError(`${path}: file name does not match game_version ${gameVersion}`);
  return {
    gameVersion,
    executableSha256: requiredString(raw.executable_sha256, `${path} executable_sha256`),
    guiPackSha256: requiredString(raw.gui_pack_sha256, `${path} gui_pack_sha256`),
    exePatches: asObject(raw.exe_patches, `${path} exe_patches`) as VersionRecord['exePatches'],
    guiPatches: asObject(raw.gui_patches, `${path} gui_patches`) as VersionRecord['guiPatches'],
    unavailable: asObject(raw.unavailable ?? {}, `${path} unavailable`) as VersionRecord['unavailable'],
  };
}

export function compareVersions(left: string, right: string): number {
  const a = left.split('.').map(Number);
  const b = right.split('.').map(Number);
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

function sha256(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}
