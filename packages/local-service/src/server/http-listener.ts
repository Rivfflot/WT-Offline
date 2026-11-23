/**
 * The local service's one listening port. Every address in the game's network.blk points
 * here, so besides HTTP it also receives connections in other protocols
 * (TLS from addresses that still say https://, the matching server's and chat's own
 * protocols). Those are recorded in the traffic log and left open without an answer.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import { describeFirstBytes } from '../traffic-log/first-bytes.ts';
import type { TrafficLog } from '../traffic-log/traffic-log.ts';
import type { ServiceRequest } from './exchange.ts';
import { parseRequestTarget } from './request-target.ts';
import type { Router } from './router.ts';

const MAX_BODY_BYTES = 64 * 1024 * 1024;
/** Lets a launcher check that this process is the local service and is ready. */
export const HEALTH_PATH = '/_wto/health';

export function createListener(router: Router, log: TrafficLog): Server {
  const connections = new WeakMap<Socket, number>();
  let nextConnection = 0;
  const connectionOf = (socket: Socket) => connections.get(socket) ?? 0;

  const server = createServer({ requestTimeout: 0, headersTimeout: 0, keepAliveTimeout: 0 }, (incoming, outgoing) => {
    readBody(incoming).then(
      (body) => respond(incoming, outgoing, body),
      () => outgoing.writeHead(413).end(),
    );
  });

  function respond(incoming: IncomingMessage, outgoing: ServerResponse, body: Buffer): void {
    const target = parseRequestTarget(incoming.url ?? '/');
    if (target.originalHost === undefined && target.path === HEALTH_PATH) {
      outgoing.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ app: 'wto-local-service', pid: process.pid }));
      return;
    }
    const request: ServiceRequest = { method: incoming.method ?? 'GET', ...target, headers: incoming.headers, body };
    const { service, response } = router.route(request);
    log.exchange(request, service, response, connectionOf(incoming.socket));
    outgoing.writeHead(response.status, response.headers ?? {});
    outgoing.end(response.body ?? '');
  }

  server.on('connection', (socket: Socket) => {
    nextConnection += 1;
    const id = nextConnection;
    connections.set(socket, id);
    log.connectionOpened(id, socket.remotePort);
    socket.on('close', () => log.connectionClosed(id, socket.bytesRead, socket.bytesWritten));
  });

  server.on('clientError', (error: NodeJS.ErrnoException & { rawPacket?: Buffer }, socket: Socket) => {
    if (error.rawPacket && error.rawPacket.length > 0) {
      log.nonHttpConnection(connectionOf(socket), describeFirstBytes(error.rawPacket), error.code ?? error.message);
      return;
    }
    socket.destroy();
  });

  server.on('upgrade', (incoming: IncomingMessage, socket: Socket) => {
    const target = parseRequestTarget(incoming.url ?? '/');
    log.webSocket(connectionOf(socket), { method: incoming.method ?? 'GET', ...target, headers: incoming.headers, body: Buffer.alloc(0) });
    socket.destroy();
  });

  return server;
}

function readBody(incoming: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    incoming.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('request body too large'));
        incoming.destroy();
        return;
      }
      chunks.push(chunk);
    });
    incoming.on('end', () => resolve(Buffer.concat(chunks)));
    incoming.on('error', reject);
  });
}
