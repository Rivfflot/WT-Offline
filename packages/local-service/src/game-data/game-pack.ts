/**
 * Read BLK documents out of one of the player's game data packs (implementation notes: the
 * game's own files are the source of every static fact; nothing is shipped with us).
 */
import { readFileSync } from 'node:fs';
import { decodeBlk, parseSharedNameMap, type BlkBlock, type SharedNameContext } from '@wto/blk';
import { getFile, NAME_MAP_PATH, readArchive, type Archive } from '@wto/vromfs';

export class GamePack {
  readonly #archive: Archive;
  readonly #shared: SharedNameContext;

  private constructor(archive: Archive) {
    this.#archive = archive;
    const dictionary = findDictionary(archive);
    const names = archive.files.has(NAME_MAP_PATH) ? parseSharedNameMap(getFile(archive, NAME_MAP_PATH), dictionary).names : [];
    this.#shared = { names, dictionary };
  }

  static open(packPath: string): GamePack {
    return new GamePack(readArchive(readFileSync(packPath)));
  }

  readBlk(pathInPack: string): BlkBlock {
    return decodeBlk(getFile(this.#archive, pathInPack), this.#shared);
  }
}

function findDictionary(archive: Archive): Uint8Array | undefined {
  const dictionaries = [...archive.files.keys()].filter((path) => path.endsWith('.dict'));
  if (dictionaries.length > 1) throw new Error(`the data pack has several zstd dictionaries: ${dictionaries.join(', ')}`);
  return dictionaries.length ? archive.files.get(dictionaries[0]!) : undefined;
}
