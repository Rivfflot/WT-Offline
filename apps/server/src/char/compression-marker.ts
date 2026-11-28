/**
 * Data answers of the char service start with one byte naming how the rest is compressed.
 *
 * Source: aces.exe 2.61.0.37. The client's table of compression methods is filled at
 * 0x3373cd0 (name, implementation, marker byte); the answer is unpacked by
 * processPotentiallyCompressedAnswer (0x3372190), which takes the bytes after an 'i' marker
 * as they are. Only the methods Node can unpack are decoded here.
 */
import { gunzipSync, inflateSync, zstdDecompressSync } from 'node:zlib';

export const MARKER_NONE = 0x69; // 'i'

const DECODERS: ReadonlyMap<number, { readonly name: string; readonly unpack?: (data: Uint8Array) => Uint8Array }> = new Map([
  [MARKER_NONE, { name: 'none', unpack: (data: Uint8Array) => data }],
  [0x5a, { name: 'zstd', unpack: (data: Uint8Array) => zstdDecompressSync(data) }], // 'Z'
  [0x7a, { name: 'zlib', unpack: (data: Uint8Array) => inflateSync(data) }], // 'z'
  [0x1f, { name: 'gzip', unpack: (data: Uint8Array) => gunzipSync(data) }],
  [0x4c, { name: 'lz4hc' }], // 'L'
  [0x6c, { name: 'lz4' }], // 'l'
  [0x73, { name: 'snappy' }], // 's'
  [0x62, { name: 'bzip2' }], // 'b'
  [0x56, { name: 'vromfs' }], // 'V'
]);

export interface UnpackResult {
  readonly method: string;
  /** Undefined when the method is known but cannot be unpacked here. */
  readonly data: Uint8Array | undefined;
}

/** Undefined when the first byte is not a compression marker. */
export function unpackMarked(bytes: Uint8Array): UnpackResult | undefined {
  const decoder = DECODERS.get(bytes[0] ?? -1);
  if (!decoder) return undefined;
  // gzip's marker is the first byte of the gzip stream itself.
  const rest = decoder.name === 'gzip' ? bytes : bytes.subarray(1);
  return { method: decoder.name, data: decoder.unpack ? decoder.unpack(rest) : undefined };
}

export function markUncompressed(data: Uint8Array): Uint8Array {
  const marked = new Uint8Array(data.length + 1);
  marked[0] = MARKER_NONE;
  marked.set(data, 1);
  return marked;
}
