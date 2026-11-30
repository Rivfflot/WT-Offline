/**
 * Extract datasets once and reuse the result while the game files stay the same:
 *
 * 1. every pack the dataset read has the same size and modification time as when it was
 *    extracted: use the cached result;
 * 2. otherwise compare the SHA-1 of the files the dataset actually read (and of the file
 *    listings it used): all equal, the result still holds, so only the pack stamps are
 *    updated (the build rewrites char.vromfs.bin on every launch without touching what
 *    the datasets read);
 * 3. otherwise extract again.
 *
 * Cache entries live in <data folder>/cache/datasets/<dataset id>.json.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BlkBlock } from '@wto/blk';
import { writeFileAtomic } from '../../storage/atomic-file.ts';
import type { GameFiles, GamePackName, PackStamp } from '../game-files.ts';
import type { Dataset, DatasetSource } from './dataset.ts';

interface FileInput {
  readonly pack: GamePackName;
  readonly path: string;
  readonly sha1: string;
}

interface ListingInput {
  readonly pack: GamePackName;
  readonly sha1: string;
}

interface CacheEntry {
  readonly id: string;
  readonly version: number;
  readonly packs: Partial<Record<GamePackName, PackStamp>>;
  readonly files: readonly FileInput[];
  readonly listings: readonly ListingInput[];
  readonly data: unknown;
}

export type DatasetOrigin = 'cache' | 'cache, verified by content' | 'extracted';

export class DatasetCache {
  readonly #folder: string;
  readonly #gameFiles: GameFiles;
  readonly #report: (line: string) => void;

  constructor(dataFolder: string, gameFiles: GameFiles, report: (line: string) => void) {
    this.#folder = join(dataFolder, 'cache', 'datasets');
    this.#gameFiles = gameFiles;
    this.#report = report;
  }

  load<T>(dataset: Dataset<T>): T {
    const entryPath = join(this.#folder, `${dataset.id}.json`);
    const cached = readEntry(entryPath);
    if (cached && cached.id === dataset.id && cached.version === dataset.version) {
      if (this.#stampsMatch(cached)) return this.#use(dataset, cached, 'cache');
      if (this.#contentMatches(cached)) {
        writeEntry(entryPath, { ...cached, packs: this.#stamps(Object.keys(cached.packs) as GamePackName[]) });
        return this.#use(dataset, cached, 'cache, verified by content');
      }
    }
    const started = Date.now();
    const tracked = new TrackedSource(this.#gameFiles);
    const data = dataset.extract(tracked);
    const entry: CacheEntry = {
      id: dataset.id,
      version: dataset.version,
      packs: this.#stamps(tracked.packs()),
      files: tracked.files(),
      listings: tracked.listings(),
      data,
    };
    writeEntry(entryPath, entry);
    this.#report(`dataset ${dataset.id}: extracted in ${Date.now() - started} ms (${entry.files.length} files)`);
    return data;
  }

  #use<T>(dataset: Dataset<T>, entry: CacheEntry, origin: DatasetOrigin): T {
    this.#report(`dataset ${dataset.id}: ${origin}`);
    return entry.data as T;
  }

  #stamps(packs: readonly GamePackName[]): Partial<Record<GamePackName, PackStamp>> {
    return Object.fromEntries(packs.map((pack) => [pack, this.#gameFiles.packStamp(pack)]));
  }

  #stampsMatch(entry: CacheEntry): boolean {
    return Object.entries(entry.packs).every(([pack, stamp]) => {
      const current = this.#gameFiles.packStamp(pack as GamePackName);
      return stamp !== undefined && current.size === stamp.size && current.mtimeMs === stamp.mtimeMs;
    });
  }

  #contentMatches(entry: CacheEntry): boolean {
    return entry.files.every(({ pack, path, sha1 }) => this.#gameFiles.pack(pack).fileDigest(path) === sha1)
      && entry.listings.every(({ pack, sha1 }) => listingDigest(this.#gameFiles.pack(pack).paths()) === sha1);
  }
}

/** Reads through to the game files and remembers every input. */
class TrackedSource implements DatasetSource {
  readonly #gameFiles: GameFiles;
  readonly #files = new Map<string, FileInput>();
  readonly #listings = new Map<GamePackName, ListingInput>();

  constructor(gameFiles: GameFiles) {
    this.#gameFiles = gameFiles;
  }

  readBlk(pack: GamePackName, path: string): BlkBlock {
    return this.#trackFile(pack, path).readBlk(path);
  }

  readText(pack: GamePackName, path: string): string {
    return this.#trackFile(pack, path).readText(path);
  }

  readBytes(pack: GamePackName, path: string): Uint8Array {
    return this.#trackFile(pack, path).readBytes(path);
  }

  #trackFile(pack: GamePackName, path: string) {
    const gamePack = this.#gameFiles.pack(pack);
    const sha1 = gamePack.fileDigest(path);
    if (sha1 === undefined) throw new Error(`${pack} has no file ${path}`);
    this.#files.set(`${pack}/${path}`, { pack, path, sha1 });
    return gamePack;
  }

  listFiles(pack: GamePackName): readonly string[] {
    const paths = this.#gameFiles.pack(pack).paths();
    this.#listings.set(pack, { pack, sha1: listingDigest(paths) });
    return paths;
  }

  packs(): GamePackName[] {
    return [...new Set([...this.#files.values(), ...this.#listings.values()].map((input) => input.pack))];
  }

  files(): FileInput[] {
    return [...this.#files.values()];
  }

  listings(): ListingInput[] {
    return [...this.#listings.values()];
  }
}

function listingDigest(paths: readonly string[]): string {
  return createHash('sha1').update(paths.join('\n')).digest('hex');
}

function readEntry(path: string): CacheEntry | undefined {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as CacheEntry;
  } catch {
    return undefined;
  }
}

function writeEntry(path: string, entry: CacheEntry): void {
  try {
    writeFileAtomic(path, JSON.stringify(entry));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    // Another worker updating the same cache file on Windows can hold a brief lock; reading stays valid.
    if (code === 'EPERM' || code === 'EBUSY' || code === 'EACCES') return;
    throw error;
  }
}
