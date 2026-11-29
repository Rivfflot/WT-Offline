/**
 * Version records: one file per game build the patches were checked on, under patches/versions/
 * (`<game version>.jsonc`). A record says which variant of every patch and native site applies to
 * that build and where, the native values resolved on it, and what is unavailable on it. The developer writes it with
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
import { loadNativeModules } from './native/native-definition.ts';
import { resolveNativeModules } from './native/native-resolve.ts';
import { localEndpoint } from './network/local-endpoint.ts';
import { patchSetFolders } from './patch-set.ts';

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
  /** Native module -> site -> the variant that locates it. */
  readonly nativeModules: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** Value name -> value, as the hook library receives them (native-settings.ts). */
  readonly nativeValues: Readonly<Record<string, string>>;
  /** Patch id (`native/<module>` for native modules) -> why it is unavailable on this build. */
  readonly unavailable: Readonly<Record<string, string>>;
}

export interface RecordInputs {
  readonly executable: Uint8Array;
  readonly guiPack: Uint8Array;
  /** Root of the patch set (patch-set.ts). */
  readonly patches: string;
}

/** Check every patch against the stock files of one build. */
export function checkGameBuild(inputs: RecordInputs): VersionRecord {
  const gameVersion = executableVersion(inputs.executable);
  if (!gameVersion) throw new DefinitionError('the executable has no version resource');
  const folders = patchSetFolders(inputs.patches);
  const image = new PeImage(inputs.executable);
  const exePlan = planPatches(image, loadPatches(folders.exe));
  const gui = rebuildGuiPack(inputs.guiPack, localEndpoint(CHECK_PORT), folders.gui);
  const native = resolveNativeModules(image, loadNativeModules(folders.native));
  return {
    gameVersion,
    executableSha256: sha256(inputs.executable),
    guiPackSha256: sha256(inputs.guiPack),
    exePatches: Object.fromEntries(exePlan.writes.map((write) => [write.patchId, { variant: write.variant, rva: `0x${write.rva.toString(16)}` }])),
    guiPatches: Object.fromEntries(gui.applied.map((item) => [item.patch.id, { variant: item.variant.writtenFor }])),
    nativeModules: Object.fromEntries([...native.available].map(([module, sites]) => [module, Object.fromEntries(sites)])),
    nativeValues: Object.fromEntries([...native.values].sort(([a], [b]) => a.localeCompare(b)).map(([name, value]) => [name, hexValue(value)])),
    unavailable: Object.fromEntries([...exePlan.failures, ...gui.failures, ...native.failures].map((failure) => [failure.patchId, failure.reason])),
  };
}

export function formatVersionRecord(record: VersionRecord): string {
  const body = {
    game_version: record.gameVersion,
    executable_sha256: record.executableSha256,
    gui_pack_sha256: record.guiPackSha256,
    exe_patches: record.exePatches,
    gui_patches: record.guiPatches,
    native_modules: record.nativeModules,
    native_values: record.nativeValues,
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

/** The game versions the patch set `patches` has a record for. */
export function recordedGameVersions(patches: string): string[] {
  return loadVersionRecords(patchSetFolders(patches).versions).map((record) => record.gameVersion);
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
    nativeModules: asObject(raw.native_modules ?? {}, `${path} native_modules`) as VersionRecord['nativeModules'],
    nativeValues: asObject(raw.native_values ?? {}, `${path} native_values`) as VersionRecord['nativeValues'],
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

function hexValue(value: number): string {
  return value < 0 ? `-0x${(-value).toString(16)}` : `0x${value.toString(16)}`;
}

function sha256(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}
