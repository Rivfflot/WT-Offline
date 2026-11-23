/**
 * Rebuild a data pack with one of its BLK documents edited. Every other file of the pack is
 * kept byte for byte. The edited document is stored self-contained (it no longer depends on
 * the pack's shared name map), which the game accepts in every loading mode
 *.
 */
import { decodeBlk, encodeBlk, parseSharedNameMap, type BlkBlock } from '@wto/blk';
import { getFile, NAME_MAP_PATH, putFile, readArchive, writeArchive, type Archive } from '@wto/vromfs';

export interface PackEditResult<T> {
  readonly pack: Uint8Array;
  readonly report: T;
}

export function editPackBlk<T>(stockPack: Uint8Array, blkPath: string, edit: (root: BlkBlock) => T): PackEditResult<T> {
  const archive = readArchive(stockPack);
  const dictionary = findDictionary(archive);
  const names = archive.files.has(NAME_MAP_PATH) ? parseSharedNameMap(getFile(archive, NAME_MAP_PATH), dictionary).names : [];
  const root = decodeBlk(getFile(archive, blkPath), { names, dictionary });
  const report = edit(root);
  putFile(archive, blkPath, encodeBlk(root));
  return { pack: writeArchive(archive), report };
}

/** The pack's zstd dictionary, if it has one. */
function findDictionary(archive: Archive): Uint8Array | undefined {
  const dictionaries = [...archive.files.keys()].filter((path) => path.endsWith('.dict'));
  if (dictionaries.length > 1) throw new Error(`the data pack has several zstd dictionaries: ${dictionaries.join(', ')}`);
  return dictionaries.length ? archive.files.get(dictionaries[0]!) : undefined;
}
