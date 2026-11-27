/**
 * Dataset and local DXP2 scanner for Hangar and Marketplace decals.
 *
 * Why this exists:
 * - char.vromfs.bin config/decals.blk lists all stock and marketplace decals (1,598 blocks)
 *   with category, group, costGold, unlock, marketplaceItemdefId, and aspect_ratio, but omits
 *   lod0 / lod1 texture fields because the online client merges downloadable_decals.<hash>.blk
 *   into sharedDecalsBlk first (aces.exe 2.61.0.37 0xd41050 -> 0xd47e20 -> 0xd48380).
 * - In webdlcontent::getDecalsBlk (0xd415d6..0xd4183d), any decal block without a lod0 string
 *   and without a local managed texture "<name>*" (get_managed_texture_id, 0x31aec00) is
 *   deleted from sharedDecalsBlk ("failed to find texture for decal '%s', skipping it").
 * - Stock client installations only ship built-in decal textures in content/base/res/decals.dxp.bin
 *   (DxP2 v2 pack: lang, panther, star). Extracting the decal list via DatasetCache and scanning
 *   any local *decal*.dxp.bin headers lets DownloadableContentService populate every decal block
 *   with valid lod0/lod1 and 32-byte DDSx headers without outbound CDN requests.
 */
import { closeSync, existsSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { numberField } from './blk-fields.ts';
import type { Dataset } from './dataset.ts';

const DECALS_CONFIG_PATH = 'config/decals.blk';

/** DxP2 v2 pack header constants (verified on content/base/res/decals.dxp.bin). */
const DXP2_MAGIC = 0x32507844; // "DxP2"
const DXP2_VERSION = 2;
const DXP2_PREAMBLE_BYTES = 0x10;
const DXP2_MAX_HEADER_BYTES = 4 * 1024 * 1024;

/** Dagor ddsx::Header binary layout constants (32 bytes, verified at aces.exe 0xd49e00). */
const DDSX_HEADER_BYTES = 32;
const DDSX_MAGIC = 0x78534444; // "DDSx"
const DDSX_DXT5_FOURCC = 0x35545844; // "DXT5"
const DDSX_COMPRESSION_MASK = 0x0fffffff;
const DDSX_UNPACKED_DECAL_FLAGS = 0x00000044;
const DDSX_DECAL_QUALITY_WORD = 0x7401;
const DXT5_BLOCK_BYTES = 16;

export interface DecalConfigEntry {
  readonly name: string;
  readonly aspectRatio: number;
}

export interface DxpDecalTexture {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly aspectRatio: number;
  /** Base64-encoded 32-byte unpacked ddsx::Header expected in hdr0 / hdr1 (0xd49e00). */
  readonly ddsxHeaderBase64: string;
}

export const decalTextures: Dataset<readonly DecalConfigEntry[]> = {
  id: 'decal-textures',
  version: 1,
  extract: (source) =>
    source.readBlk('char.vromfs.bin', DECALS_CONFIG_PATH).blocks.map((entry) => {
      const ratio = numberField(entry, 'aspect_ratio');
      return {
        name: entry.name,
        aspectRatio: ratio !== undefined && Number.isFinite(ratio) && ratio > 0 ? ratio : 1,
      };
    }),
};

/** Scan local *decal*.dxp.bin headers inside the game folder, keyed by lowercase texture name. */
export function scanLocalDecalDxp(gameFolder?: string): ReadonlyMap<string, DxpDecalTexture> {
  const found = new Map<string, DxpDecalTexture>();
  if (!gameFolder || !existsSync(gameFolder)) return found;
  for (const dxpPath of candidateDecalDxpPaths(gameFolder)) {
    for (const entry of readDxp2DecalHeaders(dxpPath)) {
      const key = entry.name.toLowerCase();
      if (!found.has(key)) found.set(key, entry);
    }
  }
  return found;
}

/** Synthesize a 32-byte Dagor DXT5 ddsx::Header (base64) matching downloadable_decals.blk. */
export function makeDdsxDxt5HeaderBase64(width: number, height: number): string {
  const header = Buffer.alloc(DDSX_HEADER_BYTES);
  header.writeUInt32LE(DDSX_MAGIC, 0);
  header.writeUInt32LE(DDSX_DXT5_FOURCC, 4);
  header.writeUInt32LE(DDSX_UNPACKED_DECAL_FLAGS, 8);
  header.writeUInt16LE(width, 12);
  header.writeUInt16LE(height, 14);
  const { levels, memSize } = dxt5MipChainSize(width, height);
  header[16] = levels;
  header.writeUInt16LE(DDSX_DECAL_QUALITY_WORD, 22);
  header.writeUInt32LE(memSize, 24);
  return header.toString('base64');
}

function dxt5MipChainSize(width: number, height: number): { readonly levels: number; readonly memSize: number } {
  let w = Math.max(1, Math.trunc(width));
  let h = Math.max(1, Math.trunc(height));
  let levels = 0;
  let memSize = 0;
  for (;;) {
    levels += 1;
    memSize += Math.max(1, Math.ceil(w / 4)) * Math.max(1, Math.ceil(h / 4)) * DXT5_BLOCK_BYTES;
    if (w === 1 && h === 1) break;
    w = Math.max(1, w >> 1);
    h = Math.max(1, h >> 1);
  }
  return { levels, memSize };
}

function candidateDecalDxpPaths(gameFolder: string): string[] {
  const paths = new Set<string>();
  const addResFolder = (resFolder: string): void => {
    if (!existsSync(resFolder)) return;
    try {
      for (const item of readdirSync(resFolder, { withFileTypes: true })) {
        if (item.isFile() && /decal.*\.dxp\.bin$/i.test(item.name)) paths.add(join(resFolder, item.name));
      }
    } catch { /* unreadable optional pack folder */ }
  };
  addResFolder(join(gameFolder, 'res'));
  addResFolder(join(gameFolder, 'content', 'base', 'res'));
  const contentRoot = join(gameFolder, 'content');
  if (existsSync(contentRoot)) {
    try {
      for (const pkg of readdirSync(contentRoot, { withFileTypes: true })) {
        if (pkg.isDirectory() && pkg.name !== 'base') addResFolder(join(contentRoot, pkg.name, 'res'));
      }
    } catch { /* unreadable optional content root */ }
  }
  return [...paths];
}

function readDxp2DecalHeaders(dxpPath: string): DxpDecalTexture[] {
  const headerBuf = readDxp2HeaderSlice(dxpPath);
  if (!headerBuf) return [];
  const count = headerBuf.readUInt32LE(0x08);
  const namesTable = DXP2_PREAMBLE_BYTES + headerBuf.readUInt32LE(0x10);
  const ddsxTable = DXP2_PREAMBLE_BYTES + headerBuf.readUInt32LE(0x20);
  if (namesTable + count * 8 > headerBuf.length || ddsxTable + count * DDSX_HEADER_BYTES > headerBuf.length) {
    return [];
  }
  const textures: DxpDecalTexture[] = [];
  for (let i = 0; i < count; i++) {
    const nameOffset = DXP2_PREAMBLE_BYTES + Number(headerBuf.readBigUInt64LE(namesTable + i * 8));
    const rawName = readNullTerminatedAscii(headerBuf, nameOffset);
    const starIndex = rawName.indexOf('*');
    const cleanName = (starIndex >= 0 ? rawName.slice(0, starIndex) : rawName).trim();
    const ddsxSlice = headerBuf.subarray(ddsxTable + i * DDSX_HEADER_BYTES, ddsxTable + (i + 1) * DDSX_HEADER_BYTES);
    if (!cleanName || ddsxSlice.readUInt32LE(0) !== DDSX_MAGIC) continue;
    const width = ddsxSlice.readUInt16LE(12);
    const height = ddsxSlice.readUInt16LE(14);
    if (width === 0 || height === 0) continue;
    textures.push({
      name: cleanName,
      width,
      height,
      aspectRatio: width / height,
      ddsxHeaderBase64: normalizeDdsxHeader(ddsxSlice),
    });
  }
  return textures;
}

function readDxp2HeaderSlice(dxpPath: string): Buffer | undefined {
  let fd: number | undefined;
  try {
    fd = openSync(dxpPath, 'r');
    const preamble = Buffer.alloc(DXP2_PREAMBLE_BYTES);
    if (readSync(fd, preamble, 0, DXP2_PREAMBLE_BYTES, 0) < DXP2_PREAMBLE_BYTES) return undefined;
    if (preamble.readUInt32LE(0) !== DXP2_MAGIC || preamble.readUInt32LE(4) !== DXP2_VERSION) return undefined;
    const hdrSize = preamble.readUInt32LE(0x0c);
    if (hdrSize === 0 || hdrSize > DXP2_MAX_HEADER_BYTES) return undefined;
    const total = DXP2_PREAMBLE_BYTES + hdrSize;
    const full = Buffer.alloc(total);
    preamble.copy(full, 0);
    if (readSync(fd, full, DXP2_PREAMBLE_BYTES, hdrSize, DXP2_PREAMBLE_BYTES) < hdrSize) return undefined;
    return full;
  } catch {
    return undefined;
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd); } catch { /* ignore close failure */ }
    }
  }
}

function normalizeDdsxHeader(rawHeader: Uint8Array): string {
  const unpacked = Buffer.from(rawHeader);
  unpacked.writeUInt32LE(unpacked.readUInt32LE(8) & DDSX_COMPRESSION_MASK, 8);
  unpacked.writeUInt32LE(0, 28);
  return unpacked.toString('base64');
}

function readNullTerminatedAscii(buffer: Buffer, offset: number): string {
  if (offset < 0 || offset >= buffer.length) return '';
  let end = offset;
  while (end < buffer.length && buffer[end] !== 0) end += 1;
  return buffer.subarray(offset, end).toString('ascii');
}
