/**
 * Decal and skin indexes stored in char.vromfs.bin, for a game copy that has no decal source
 * from the player (player-decal-cache.ts): every decal of the stock list shows one of the
 * client's built-in decal textures as a placeholder.
 *
 * How the client gets its decal list (aces.exe 2.61.0.37):
 * - webdlcontent init (0xd3bc40) first calls the vromfs index loader (0xd3cc60, also run when
 *   regional.vromfs.bin is mounted, 0x15fe55b). If the setting debug{ dldataAllowVromIndex:b }
 *   (default true) allows it and the mounted packs hold both dldata/downloadable_skins.blk and
 *   dldata/downloadable_decals.blk, it loads them ("vromfs:dldata/downloadable_decals.blk"),
 *   registers the decals (0xd3da50) and returns true; init then skips the download path
 *   (jne 0xd3cc0d). No content hash and no signature is checked on this path.
 * - Otherwise the client reads dldata_s.info and looks for downloadable_decals.<hash>.blk in
 *   its web cache folder (cache/content/, 0xd3e710 -> 0xd3f610). It does not download the
 *   index there: a missing file leaves the list empty ("dldata: selected existing ...",
 *   "registering 0 decals"), and a file that fails the signature check over its last 0x100
 *   bytes (0xd383e0, "dlData: <%s> signature check failed") is deleted. An index the offline
 *   version makes can only reach the client through the vromfs path.
 * - Each decal is registered as the managed texture "<lod0>*?<texProps_lod0>" (0xd44fc0). The
 *   texture manager drops everything from the last '?' before the name lookup (DagorEngine
 *   prog/engine/baseUtil/texMetaData.cpp TextureMetaData::decode), so lod0 "star" resolves to
 *   "star*" from content/base/res/decals.dxp.bin. Only if no such texture is registered does
 *   the client create a downloadable one from the hdr0 header (0xd49e00).
 * - config/decals.blk (char.vromfs.bin) is laid over the index afterwards (0xd48380, not
 *   re-verified) and gives each decal its category, aspect ratio, price, unlock and
 *   marketplace id; the index only adds textures.
 */
import { emptyBlock, encodeBlk, type BlkBlock } from '@wto/blk';
import type { AddedFile } from '../pack-edit.ts';

export const DECALS_CONFIG_PATH = 'config/decals.blk';
export const SKINS_INDEX_PATH = 'dldata/downloadable_skins.blk';
export const DECALS_INDEX_PATH = 'dldata/downloadable_decals.blk';

interface PlaceholderTexture {
  /** Texture name in content/base/res/decals.dxp.bin (without the trailing '*'). */
  readonly name: string;
  readonly width: number;
  readonly height: number;
}

/** Built-in decal textures of the stock client (decals.dxp.bin: lang, panther, star). */
const SQUARE_PLACEHOLDER: PlaceholderTexture = { name: 'star', width: 512, height: 512 };
const WIDE_PLACEHOLDER: PlaceholderTexture = { name: 'panther', width: 512, height: 256 };
/** Offline design: decals at least this much wider than tall use the wide placeholder. */
const WIDE_ASPECT_RATIO = 1.5;

/** Dagor ddsx::Header (32 bytes) of an unpacked DXT5 texture, the layout hdr0/hdr1 carry. */
const DDSX_HEADER_BYTES = 32;
const DDSX_MAGIC = 0x78534444; // "DDSx"
const DDSX_DXT5_FOURCC = 0x35545844; // "DXT5"
const DDSX_UNPACKED_FLAGS = 0x00000044;
const DDSX_QUALITY_WORD = 0x7401;
const DXT5_BLOCK_BYTES = 16;

export interface OfflineDecalIndex {
  readonly files: readonly AddedFile[];
  readonly decals: number;
}

export function offlineDecalIndex(decalsConfig: BlkBlock): OfflineDecalIndex {
  const square = textureParams(SQUARE_PLACEHOLDER);
  const wide = textureParams(WIDE_PLACEHOLDER);
  const index: BlkBlock = {
    name: '',
    params: [],
    blocks: decalsConfig.blocks.map((decal) => ({
      name: decal.name,
      params: aspectRatio(decal) >= WIDE_ASPECT_RATIO ? wide : square,
      blocks: [],
    })),
  };
  return {
    files: [
      { path: SKINS_INDEX_PATH, content: encodeBlk(emptyBlock()) },
      { path: DECALS_INDEX_PATH, content: encodeBlk(index) },
    ],
    decals: index.blocks.length,
  };
}

function aspectRatio(decal: BlkBlock): number {
  const value = decal.params.find((param) => param.name === 'aspect_ratio')?.value;
  return value?.type === 'real' && Number.isFinite(value.value) && value.value > 0 ? value.value : 1;
}

function textureParams(texture: PlaceholderTexture): BlkBlock['params'] {
  const header = ddsxDxt5Header(texture.width, texture.height);
  return [
    { name: 'hdr0', value: { type: 'string', value: header } },
    { name: 'lod0', value: { type: 'string', value: texture.name } },
    { name: 'hdr1', value: { type: 'string', value: header } },
    { name: 'lod1', value: { type: 'string', value: texture.name } },
  ];
}

/** Base64 of the 32-byte header; read by 0xd49e00 only when the texture is not registered. */
function ddsxDxt5Header(width: number, height: number): string {
  const header = Buffer.alloc(DDSX_HEADER_BYTES);
  header.writeUInt32LE(DDSX_MAGIC, 0);
  header.writeUInt32LE(DDSX_DXT5_FOURCC, 4);
  header.writeUInt32LE(DDSX_UNPACKED_FLAGS, 8);
  header.writeUInt16LE(width, 12);
  header.writeUInt16LE(height, 14);
  let w = width;
  let h = height;
  let levels = 0;
  let memSize = 0;
  for (;;) {
    levels += 1;
    memSize += Math.ceil(w / 4) * Math.ceil(h / 4) * DXT5_BLOCK_BYTES;
    if (w === 1 && h === 1) break;
    w = Math.max(1, w >> 1);
    h = Math.max(1, h >> 1);
  }
  header[16] = levels;
  header.writeUInt16LE(DDSX_QUALITY_WORD, 22);
  header.writeUInt32LE(memSize, 24);
  return header.toString('base64');
}
