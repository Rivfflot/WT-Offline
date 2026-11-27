/**
 * Downloadable content (dldata): the list of the current skin and decal indexes, and the
 * indexes themselves.
 *
 * - dldata_s.info, from the public-configs host (webdlcontent::init, aces.exe 2.61.0.37
 *   0xd3eb40, "%s/dldata_s.info"): a BLK whose strings "skin" and "decal" hold the content
 *   hashes of the two indexes (0xd3eed3..0xd3f2bd).
 * - downloadable_skins.<hash>.blk and downloadable_decals.<hash>.blk, from the dldata hosts
 *   (network.blk skinsDecalsCDN, e.g. dldata-aws.warthunder.com/production/). The client
 *   checks size and SHA-1 against the hash (content-hash.ts).
 */
import { emptyBlock, encodeBlk, formatBlkText, setParam } from '@wto/blk';
import { scanLocalDecalDxp, type DecalConfigEntry } from '../game-data/datasets/decal-textures.ts';
import type { Service, ServiceRequest, ServiceResponse } from '../server/exchange.ts';
import { buildContentIndexes, type ContentIndex, type IndexKind } from './content-indexes.ts';

const INFO_HOST = /^public-configs[a-z0-9-]*\.(warthunder\.com|cdn\.gaijin\.net)$/;
const INFO_PATH = /^\/[a-z0-9_-]+\/dldata_s\.info$/;
const INDEX_HOST = /^dldata[a-z0-9-]*\.(warthunder\.com|cdn\.gaijin\.net)$/;
const INDEX_FILE = /\/downloadable_(skins|decals)\.([a-z2-7]{32}-[a-z2-7]{1,8})\.blk$/;

const BINARY = { 'content-type': 'application/octet-stream' };

export class DownloadableContentService implements Service {
  readonly name = 'dldata';
  readonly #indexes: ReadonlyMap<IndexKind, ContentIndex>;
  readonly #decalCount: number;
  readonly #info: { readonly bytes: Uint8Array; readonly text: string };

  constructor(decals: readonly DecalConfigEntry[] = [], gameFolder?: string) {
    this.#indexes = buildContentIndexes(decals, scanLocalDecalDxp(gameFolder));
    this.#decalCount = decals.length;
    this.#info = this.#infoBlk();
  }

  accepts(request: ServiceRequest): boolean {
    const host = request.originalHost;
    if (host === undefined || request.method !== 'GET') return false;
    return (INFO_HOST.test(host) && INFO_PATH.test(request.path)) || (INDEX_HOST.test(host) && INDEX_FILE.test(request.path));
  }

  handle(request: ServiceRequest): ServiceResponse {
    if (INFO_PATH.test(request.path)) {
      return { status: 200, headers: BINARY, body: this.#info.bytes, logNotes: { summary: 'dldata_s.info', responseText: this.#info.text } };
    }
    const match = INDEX_FILE.exec(request.path);
    const index = match ? this.#indexes.get(match[1] as ContentIndex['kind']) : undefined;
    if (!index || index.hash !== match?.[2]) {
      return { status: 404, body: 'unknown index', logNotes: { summary: `index ${request.path}: not one this service listed` } };
    }
    const detail = index.kind === 'decals' && this.#decalCount > 0 ? `${this.#decalCount} decals` : 'empty';
    return { status: 200, headers: BINARY, body: index.bytes, logNotes: { summary: `downloadable_${index.kind} (${detail})` } };
  }

  #infoBlk(): { readonly bytes: Uint8Array; readonly text: string } {
    const info = emptyBlock();
    setParam(info, 'skin', { type: 'string', value: this.#indexes.get('skins')!.hash });
    setParam(info, 'decal', { type: 'string', value: this.#indexes.get('decals')!.hash });
    return { bytes: encodeBlk(info), text: formatBlkText(info) };
  }
}
