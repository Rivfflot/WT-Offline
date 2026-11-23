/**
 * Describe the first bytes of a connection that did not speak HTTP, for the traffic log:
 * a TLS handshake (an address still using https://), or some other protocol (the matching
 * server and chat connect to the same port with their own protocols).
 */

export interface FirstBytesInfo {
  readonly kind: 'tls' | 'other';
  /** Host name the client asked for in a TLS handshake (server name indication), if any. */
  readonly serverName?: string;
  readonly hexHead: string;
  readonly textHead: string;
}

const TLS_HANDSHAKE_RECORD = 0x16;
const CLIENT_HELLO = 0x01;
const SERVER_NAME_EXTENSION = 0x0000;

export function describeFirstBytes(bytes: Uint8Array): FirstBytesInfo {
  const head = bytes.subarray(0, 64);
  const common = {
    hexHead: Buffer.from(head).toString('hex'),
    textHead: Buffer.from(head).toString('latin1').replace(/[^\x20-\x7e]/g, '.'),
  };
  if (bytes[0] !== TLS_HANDSHAKE_RECORD) return { kind: 'other', ...common };
  const serverName = readServerName(bytes);
  return serverName === undefined ? { kind: 'tls', ...common } : { kind: 'tls', serverName, ...common };
}

/** Walk a TLS ClientHello (RFC 8446 4.1.2) to the server_name extension (RFC 6066 3). */
function readServerName(bytes: Uint8Array): string | undefined {
  const view = Buffer.from(bytes);
  try {
    let at = 5;
    if (view[at] !== CLIENT_HELLO) return undefined;
    at += 4 + 2 + 32;
    at += 1 + view.readUInt8(at);
    at += 2 + view.readUInt16BE(at);
    at += 1 + view.readUInt8(at);
    const extensionsEnd = at + 2 + view.readUInt16BE(at);
    at += 2;
    while (at + 4 <= extensionsEnd) {
      const type = view.readUInt16BE(at);
      const length = view.readUInt16BE(at + 2);
      if (type === SERVER_NAME_EXTENSION) {
        const nameLength = view.readUInt16BE(at + 4 + 3);
        return view.toString('ascii', at + 4 + 5, at + 4 + 5 + nameLength);
      }
      at += 4 + length;
    }
  } catch {
    return undefined;
  }
  return undefined;
}
