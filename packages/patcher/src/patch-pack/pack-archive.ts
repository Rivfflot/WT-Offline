/**
 * Write and read the zip of an adaptation pack: `manifest.json` plus the patch set folders
 * (patch-set.ts) with their files at the same relative paths.
 *
 * Reading checks every entry before anything is written to disk: only paths inside the four
 * patch set folders, no `..`, no absolute paths, and size limits on what is unpacked.
 */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { formatManifest, MANIFEST_FILE, parseManifest, type PatchPackManifest } from './manifest.ts';
import { PatchPackError } from './patch-pack-error.ts';

export interface PatchPackFile {
  /** Relative to the patch set root, with `/` separators, e.g. `versions/2.61.0.43.jsonc`. */
  readonly path: string;
  readonly content: Uint8Array;
}

export interface PatchPackContents {
  readonly manifest: PatchPackManifest;
  readonly files: readonly PatchPackFile[];
}

const ENTRY_PATH = /^(exe|gui|native|versions)\/[A-Za-z0-9._\-/]+$/;
const RECORD_PATH = /^versions\/(\d+(?:\.\d+){3})\.jsonc$/;

/** The game versions that have a version record among the files, sorted. */
export function packGameVersions(files: readonly PatchPackFile[]): string[] {
  return files
    .map((file) => RECORD_PATH.exec(file.path)?.[1])
    .filter((version): version is string => version !== undefined)
    .sort();
}

export function writePatchPack(contents: PatchPackContents): Uint8Array {
  checkContents(contents);
  const entries: Zippable = { [MANIFEST_FILE]: strToU8(formatManifest(contents.manifest)) };
  for (const file of contents.files) entries[file.path] = file.content;
  return zipSync(entries, { level: 9 });
}

export function readPatchPack(zip: Uint8Array, maxUnpackedBytes: number): PatchPackContents {
  let declared = 0;
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(zip, {
      filter: (entry) => {
        declared += entry.originalSize;
        if (declared > maxUnpackedBytes) throw new PatchPackError('size', `the pack unpacks to more than ${maxUnpackedBytes} bytes`);
        return true;
      },
    });
  } catch (error) {
    if (error instanceof PatchPackError) throw error;
    throw new PatchPackError('contents', `the pack is not a readable zip: ${(error as Error).message}`);
  }
  const unpacked = Object.values(entries).reduce((sum, content) => sum + content.length, 0);
  if (unpacked > maxUnpackedBytes) throw new PatchPackError('size', `the pack unpacks to more than ${maxUnpackedBytes} bytes`);

  const manifestBytes = entries[MANIFEST_FILE];
  if (!manifestBytes) throw new PatchPackError('contents', `the pack has no ${MANIFEST_FILE}`);
  const manifest = parseManifest(strFromU8(manifestBytes));
  const files: PatchPackFile[] = [];
  for (const [path, content] of Object.entries(entries)) {
    if (path === MANIFEST_FILE || path.endsWith('/')) continue;
    files.push({ path, content });
  }
  const contents = { manifest, files };
  checkContents(contents);
  return contents;
}

function checkContents(contents: PatchPackContents): void {
  const seen = new Set<string>();
  for (const file of contents.files) {
    if (!isAllowedPath(file.path)) throw new PatchPackError('contents', `file not allowed in a pack: ${file.path}`);
    const key = file.path.toLowerCase();
    if (seen.has(key)) throw new PatchPackError('contents', `file listed twice: ${file.path}`);
    seen.add(key);
  }
  const recorded = packGameVersions(contents.files);
  const listed = [...contents.manifest.gameVersions].sort();
  if (recorded.join() !== listed.join()) {
    throw new PatchPackError('contents', `game_versions (${listed.join(', ')}) does not match the version records (${recorded.join(', ')})`);
  }
}

function isAllowedPath(path: string): boolean {
  if (!ENTRY_PATH.test(path)) return false;
  return path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}
