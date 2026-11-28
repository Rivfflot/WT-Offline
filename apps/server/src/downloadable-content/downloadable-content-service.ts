/**
 * Downloadable content (dldata): there is no CDN offline, so the index list and every file on
 * the dldata hosts are answered with 404, each with a note in the traffic log.
 *
 * Where the client gets its decals instead (aces.exe 2.61.0.37; packages/patcher/src/decals/):
 * - No player decal source: char.vromfs.bin holds dldata/downloadable_skins.blk and
 *   dldata/downloadable_decals.blk, the client loads them at init (0xd3bc40 -> 0xd3cc60) and
 *   never asks for dldata_s.info.
 * - Player decal source: the player's web cache folder is copied to <game>/cache/content; the
 *   client asks for dldata_s.info (webdlcontent::init 0xd3eb40, "%s/dldata_s.info"), and on
 *   failure reads its cached copy ("will fallback local copy"), whose indexes are then in the
 *   folder. Decal textures the cache lacks would be fetched from the dldata hosts
 *   (network.blk skinsDecalsCDN) and are not available.
 * The client does not download the indexes themselves (0xd3e710 only looks in the cache
 * folder), so serving them here would have no effect.
 */
import type { Service, ServiceRequest, ServiceResponse } from '../transport/exchange.ts';

const INFO_HOST = /^public-configs[a-z0-9-]*\.(warthunder\.com|cdn\.gaijin\.net)$/;
const INFO_PATH = /^\/[a-z0-9_-]+\/dldata_s\.info$/;
const CONTENT_HOST = /^dldata[a-z0-9-]*\.(warthunder\.com|cdn\.gaijin\.net)$/;

export class DownloadableContentService implements Service {
  readonly name = 'dldata';

  accepts(request: ServiceRequest): boolean {
    const host = request.originalHost;
    if (host === undefined || request.method !== 'GET') return false;
    return (INFO_HOST.test(host) && INFO_PATH.test(request.path)) || CONTENT_HOST.test(host);
  }

  handle(request: ServiceRequest): ServiceResponse {
    const summary = INFO_PATH.test(request.path)
      ? 'dldata_s.info: no CDN offline, the client falls back to its cached copy'
      : `${request.path}: no CDN offline`;
    return { status: 404, body: 'not available offline', logNotes: { summary } };
  }
}
