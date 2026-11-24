/**
 * The local service's one listening port. Every address in the game's network.blk points
 * here, and the network hook library sends every other connection of the
 * game here too (5.1), so connections arrive in several protocols. The first bytes of a
 * connection decide where it goes: the matching protocol (first byte 1, see
 * matching/matching-frame.ts) to the matching service; a TLS handshake (record type 0x16) is
 * answered with the local certificate and the decrypted stream goes to the HTTP server;
 * everything else (HTTP, other) goes to the HTTP server directly.
 */
import { createServer, type Server, type Socket } from 'node:net';
import { createSecureContext, TLSSocket } from 'node:tls';
import type { TlsCredentials } from './tls/tls-certificate.ts';
import type { MatchingRequestTable } from '../matching/matching-requests.ts';
import { MatchingService } from '../matching/matching-service.ts';
import { startsMatchingPacket } from '../matching/matching-frame.ts';
import type { TrafficLog } from '../traffic-log/traffic-log.ts';
import { createHttpServer } from './http-listener.ts';
import type { Router } from './router.ts';

export interface PortListener {
  readonly server: Server;
  readonly matching: MatchingService;
  /** Drop every open connection (on shutdown; the game keeps some open indefinitely). */
  destroyConnections(): void;
}

const TLS_HANDSHAKE = 0x16;

export function createPortListener(router: Router, matchingRequests: MatchingRequestTable, log: TrafficLog,
                                   credentials: TlsCredentials): PortListener {
  const secureContext = createSecureContext({ key: credentials.key, cert: credentials.certificate });
  const numbers = new WeakMap<Socket, number>();
  const open = new Set<Socket>();
  let lastNumber = 0;
  const http = createHttpServer(router, log, (socket) => numbers.get(socket) ?? 0);
  const matching = new MatchingService(matchingRequests, log);

  const server = createServer((socket) => {
    lastNumber += 1;
    const number = lastNumber;
    numbers.set(socket, number);
    open.add(socket);
    log.connectionOpened(number, socket.remotePort);
    socket.on('close', () => {
      open.delete(socket);
      log.connectionClosed(number, socket.bytesRead, socket.bytesWritten);
    });
    socket.on('error', () => socket.destroy());

    socket.once('data', (first: Buffer) => {
      socket.pause();
      socket.unshift(first);
      if (startsMatchingPacket(first)) matching.accept(socket, number);
      else if (first[0] === TLS_HANDSHAKE) {
        const secure = new TLSSocket(socket, { isServer: true, secureContext });
        numbers.set(secure, number);
        secure.on('error', () => socket.destroy());
        http.emit('connection', secure);
      } else http.emit('connection', socket);
      process.nextTick(() => socket.resume());
    });
  });

  return {
    server,
    matching,
    destroyConnections: () => {
      for (const socket of open) socket.destroy();
    },
  };
}
