/**
 * Apply ordered mod pack operations (`blk-patch`, `csv-patch`, or added/replaced files)
 * onto an in-memory .vromfs.bin archive without modifying stock backups.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeBlk, encodeBlk, isBinaryBlk, parseBlkText, parseSharedNameMap } from '@wto/blk';
import {
  applyBlkPatch,
  mergeLocalizationCsv,
  parseBlkPatchDocument,
  type DiscoveredMod,
  type ModdableClientPack,
} from '@wto/mods';
import { getFile, NAME_MAP_PATH, putFile, readArchive, writeArchive, type Archive } from '@wto/vromfs';

export interface PackOverlayReport {
  readonly pack: ModdableClientPack;
  readonly operationsApplied: number;
}

export function applyModPackOverlays(
  basePack: Uint8Array,
  packName: ModdableClientPack,
  mods: readonly DiscoveredMod[],
): { readonly pack: Uint8Array; readonly report: PackOverlayReport } {
  const relevant = mods.flatMap((mod) =>
    mod.content.packOperations
      .filter((op) => op.pack === packName)
      .map((op) => ({ mod, op })),
  );
  if (relevant.length === 0) {
    return { pack: basePack, report: { pack: packName, operationsApplied: 0 } };
  }

  const archive = readArchive(basePack);
  const dictionary = findDictionary(archive);
  const names = archive.files.has(NAME_MAP_PATH)
    ? parseSharedNameMap(getFile(archive, NAME_MAP_PATH), dictionary).names
    : [];

  for (const { mod, op } of relevant) {
    const sourcePath = join(mod.rootDir, ...op.sourceRelativePath.split('/'));
    const where = `mod "${mod.manifest.id}" (${op.sourceRelativePath})`;
    switch (op.action) {
      case 'blk-patch': {
        const resolvedPath = findArchivePath(archive, op.targetPath);
        if (!resolvedPath) {
          throw new Error(`${where}: target BLK "${op.targetPath}" not found in ${packName}`);
        }
        const raw = getFile(archive, resolvedPath);
        const root = isBinaryBlk(raw)
          ? decodeBlk(raw, { names, dictionary })
          : parseBlkText(Buffer.from(raw).toString('utf8'));
        const patch = parseBlkPatchDocument(readFileSync(sourcePath, 'utf8'), where);
        applyBlkPatch(root, patch, where);
        putFile(archive, resolvedPath, encodeBlk(root));
        break;
      }
      case 'csv-patch': {
        const resolvedPath = findArchivePath(archive, op.targetPath);
        if (!resolvedPath) {
          throw new Error(`${where}: target CSV "${op.targetPath}" not found in ${packName}`);
        }
        const baseText = Buffer.from(getFile(archive, resolvedPath)).toString('utf8');
        const patchText = readFileSync(sourcePath, 'utf8');
        const merged = mergeLocalizationCsv(baseText, patchText);
        putFile(archive, resolvedPath, Buffer.from(merged, 'utf8'));
        break;
      }
      case 'file': {
        const bytes = readFileSync(sourcePath);
        const resolvedPath = findArchivePath(archive, op.targetPath) ?? op.targetPath;
        if (op.targetPath.toLowerCase().endsWith('.blk') && !isBinaryBlk(bytes)) {
          const parsed = parseBlkText(bytes.toString('utf8'));
          putFile(archive, resolvedPath, encodeBlk(parsed));
        } else {
          putFile(archive, resolvedPath, bytes);
        }
        break;
      }
    }
  }

  return {
    pack: writeArchive(archive),
    report: { pack: packName, operationsApplied: relevant.length },
  };
}

function findArchivePath(archive: Archive, wanted: string): string | undefined {
  if (archive.files.has(wanted)) return wanted;
  const lower = wanted.toLowerCase();
  for (const key of archive.files.keys()) {
    if (key.toLowerCase() === lower) return key;
  }
  return undefined;
}

function findDictionary(archive: Archive): Uint8Array | undefined {
  const dictionaries = [...archive.files.keys()].filter((path) => path.endsWith('.dict'));
  return dictionaries.length === 1 ? archive.files.get(dictionaries[0]!) : undefined;
}
