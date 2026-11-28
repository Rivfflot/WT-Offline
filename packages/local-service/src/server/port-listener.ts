/**
 * The local service's single listening port. Every address in the game's network.blk points
 * here, and the network hook library routes all other outbound game
 * connections here as well (5.1). The first bytes of a connection decide which protocol handler
 * accepts it:
 * - Matching binary packet (first byte 1, matching/matching-frame.ts) -> MatchingService;
 * - Plaintext IRC handshake (`PASS` / `NICK` / `USER` / `CAP` / `PING`) -> IrcServer;
 * - TLS ClientHello (record type 0x16) -> decrypted with the local certificate, then routed
 *   to IrcServer or the HTTP server based on the first decrypted bytes;
 * - Everything else -> HTTP server directly.
 */
import { createServer, type Server, type Socket } from 'node:net';
import { createSecureContext, TLSSocket } from 'node:tls';
import { startsIrcHandshake } from '../chat/irc-protocol.ts';
import { IrcServer } from '../chat/irc-server.ts';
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
  const irc = new IrcServer();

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
      else if (startsIrcHandshake(first)) irc.accept(socket);
      else if (first[0] === TLS_HANDSHAKE) {
        const secure = new TLSSocket(socket, { isServer: true, secureContext });
        numbers.set(secure, number);
        secure.on('error', () => socket.destroy());
        secure.once('data', (innerFirst: Buffer) => {
          secure.pause();
          secure.unshift(innerFirst);
          if (startsIrcHandshake(innerFirst)) irc.accept(secure);
          else http.emit('connection', secure);
          process.nextTick(() => secure.resume());
        });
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
