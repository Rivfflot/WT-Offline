/**
 * Packets of the matching server's TCP protocol.
 *
 * Source: aces.exe 2.61.0.37, net::TCPClientImpl::readSocketData (0x55cadd0) and
 * the message unpacking at 0x44f3550. A packet is a 9-byte header and an LZ4 block:
 *
 *   byte 0      packet type (the client sends 1)
 *   bytes 1..4  packet size including the header, little endian
 *   bytes 5..8  size of the decoded payload, little endian
 *   bytes 9..   LZ4 block of the payload
 *
 * The client rejects packets of 1 MiB or more ("packet too large").
 */
import { decodeLz4Block, encodeLz4BlockLiterals } from './lz4-block.ts';

const HEADER_SIZE = 9;
const MAX_PACKET_SIZE = 0x100000;
export const PACKET_TYPE = 1;

export interface MatchingPacket {
  readonly type: number;
  readonly payload: Uint8Array;
}

/**
 * Collects bytes from one connection and hands out whole packets one at a time, so the
 * caller can stop after any packet (when the connection switches to encryption) and take
 * the bytes that follow it.
 */
export class PacketReader {
  #pending: Buffer = Buffer.alloc(0);

  append(chunk: Buffer): void {
    this.#pending = this.#pending.length === 0 ? chunk : Buffer.concat([this.#pending, chunk]);
  }

  /** The next complete packet, or undefined when more bytes are needed. */
  next(): MatchingPacket | undefined {
    if (this.#pending.length < HEADER_SIZE) return undefined;
    const size = this.#pending.readUInt32LE(1);
    if (size < HEADER_SIZE || size >= MAX_PACKET_SIZE) throw new Error(`matching: bad packet size ${size}`);
    if (this.#pending.length < size) return undefined;
    const decodedSize = this.#pending.readUInt32LE(5);
    const payload = decodeLz4Block(this.#pending.subarray(HEADER_SIZE, size), decodedSize);
    const packet = { type: this.#pending[0]!, payload };
    this.#pending = this.#pending.subarray(size);
    return packet;
  }

  /** Remove and return the bytes not yet read as packets. */
  takeRest(): Buffer {
    const rest = this.#pending;
    this.#pending = Buffer.alloc(0);
    return rest;
  }
}

export function encodePacket(payload: Uint8Array): Buffer {
  const block = encodeLz4BlockLiterals(payload);
  const packet = Buffer.alloc(HEADER_SIZE + block.length);
  packet[0] = PACKET_TYPE;
  packet.writeUInt32LE(packet.length, 1);
  packet.writeUInt32LE(payload.length, 5);
  packet.set(block, HEADER_SIZE);
  if (packet.length >= MAX_PACKET_SIZE) throw new Error(`matching: packet of ${packet.length} bytes is too large for the client`);
  return packet;
}

/** The first byte of a connection tells the matching protocol from HTTP and TLS. */
export function startsMatchingPacket(firstBytes: Uint8Array): boolean {
  return firstBytes[0] === PACKET_TYPE;
}
