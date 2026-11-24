/**
 * LZ4 block format (lz4.org, "LZ4 Block Format Description"), as the matching client uses it
 * for message payloads (aces.exe 2.61.0.37 calls LZ4_decompress_safe at 0x45afe70).
 *
 * Decoding is complete. Encoding writes a block of literals only: valid LZ4 that any decoder
 * reads, just not smaller than the input. Messages to the client are small; compression
 * buys nothing on a local connection.
 */

export function decodeLz4Block(block: Uint8Array, decodedSize: number): Uint8Array {
  const output = new Uint8Array(decodedSize);
  let at = 0;
  let out = 0;
  while (at < block.length) {
    const token = block[at++]!;
    let literalLength = token >> 4;
    if (literalLength === 15) literalLength += readLengthExtension();
    if (out + literalLength > decodedSize || at + literalLength > block.length) throw new Error('lz4: literals run past the end');
    output.set(block.subarray(at, at + literalLength), out);
    at += literalLength;
    out += literalLength;
    if (at >= block.length) break; // the last sequence has literals only
    const offset = block[at]! | (block[at + 1]! << 8);
    at += 2;
    if (offset === 0 || offset > out) throw new Error('lz4: bad match offset');
    let matchLength = (token & 15) + 4;
    if ((token & 15) === 15) matchLength += readLengthExtension();
    if (out + matchLength > decodedSize) throw new Error('lz4: match runs past the end');
    for (let i = 0; i < matchLength; i++, out++) output[out] = output[out - offset]!; // overlapping copies are allowed
  }
  if (out !== decodedSize) throw new Error(`lz4: decoded ${out} bytes, expected ${decodedSize}`);
  return output;

  function readLengthExtension(): number {
    let total = 0;
    let byte: number;
    do {
      if (at >= block.length) throw new Error('lz4: truncated length');
      byte = block[at++]!;
      total += byte;
    } while (byte === 255);
    return total;
  }
}

export function encodeLz4BlockLiterals(data: Uint8Array): Uint8Array {
  const extension: number[] = [];
  if (data.length >= 15) {
    let rest = data.length - 15;
    while (rest >= 255) {
      extension.push(255);
      rest -= 255;
    }
    extension.push(rest);
  }
  const block = new Uint8Array(1 + extension.length + data.length);
  block[0] = Math.min(data.length, 15) << 4;
  block.set(extension, 1);
  block.set(data, 1 + extension.length);
  return block;
}
