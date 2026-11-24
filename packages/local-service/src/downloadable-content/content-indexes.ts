/**
 * The indexes of downloadable skins and decals (user-made content fetched from Gaijin's CDN).
 * The local service offers none, so both indexes are empty.
 *
 * Why they are served at all: the client waits up to 60 seconds, twice, for these indexes
 * before giving up (aces.exe 2.61.0.37 0xd3fa20, "webcache: downloadable ... index hasn't
 * arrived yet"); with dldata_s.info missing, start-up took two minutes longer
 *.
 */
import { emptyBlock, encodeBlk } from '@wto/blk';
import { contentHash } from './content-hash.ts';

export type IndexKind = 'skins' | 'decals';

export interface ContentIndex {
  readonly kind: IndexKind;
  readonly bytes: Uint8Array;
  /** Names the file: downloadable_<kind>.<hash>.blk (0xd3f43d, 0xd3f491). */
  readonly hash: string;
}

export function emptyContentIndexes(): ReadonlyMap<IndexKind, ContentIndex> {
  return new Map((['skins', 'decals'] as const).map((kind) => {
    const bytes = encodeBlk(emptyBlock());
    return [kind, { kind, bytes, hash: contentHash(bytes) }];
  }));
}
