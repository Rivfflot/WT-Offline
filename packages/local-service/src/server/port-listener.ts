/**
 * The local service's one listening port. Every address in the game's network.blk points
 * here, so connections arrive in several protocols. The first bytes of
 * a connection decide where it goes: the matching protocol (first byte 1, see
 * matching/matching-frame.ts) to the matching service, everything else (HTTP, TLS, other)
 * to the HTTP server.
 */
import { createServer, type Server, type Socket } from 'node:net';
import type { MatchingRequestTable } from '../matching/matching-requests.ts';
import { MatchingService } from '../matching/matching-service.ts';
import { startsMatchingPacket } from '../matching/matching-frame.ts';
import type { TrafficLog } from '../traffic-log/traffic-log.ts';
import { createHttpServer } from './http-listener.ts';
import type { Router } from './router.ts';

export interface PortListener {
  readonly server: Server;
  /** Drop every open connection (on shutdown; the game keeps some open indefinitely). */
  destroyConnections(): void;
}

export function createPortListener(router: Router, matchingRequests: MatchingRequestTable, log: TrafficLog): PortListener {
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
      else http.emit('connection', socket);
      process.nextTick(() => socket.resume());
    });
  });

  return {
    server,
    destroyConnections: () => {
      for (const socket of open) socket.destroy();
    },
  };
}
