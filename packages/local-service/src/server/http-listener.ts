/**
 * The HTTP side of the local service's port. port-listener.ts hands it every connection
 * that is not the matching protocol (TLS already decrypted); connections in other protocols
 * (chat) are recorded in the traffic log and left open without an answer.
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

/** Connection number given by the port listener, for the traffic log. */
export type ConnectionNumbers = (socket: Socket) => number;

export function createHttpServer(router: Router, log: TrafficLog, connectionOf: ConnectionNumbers): Server {
  const server = createServer({ requestTimeout: 0, headersTimeout: 0, keepAliveTimeout: 0 }, (incoming, outgoing) => {
    void readBody(incoming).then(
      (body) => respond(incoming, outgoing, body),
      () => { outgoing.writeHead(413).end(); },
    ).catch((error: Error) => outgoing.destroy(error));
  });

  async function respond(incoming: IncomingMessage, outgoing: ServerResponse, body: Buffer): Promise<void> {
    const target = parseRequestTarget(incoming.url ?? '/', incoming.headers.host);
    if (target.originalHost === undefined && target.path === HEALTH_PATH) {
      outgoing.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ app: 'wto-local-service', pid: process.pid }));
      return;
    }
    const request: ServiceRequest = { method: incoming.method ?? 'GET', ...target, headers: incoming.headers, body };
    const connection = connectionOf(incoming.socket);
    const { service, response } = await router.route(request);
    if (outgoing.destroyed) return;
    log.exchange(request, service, response, connection);
    outgoing.writeHead(response.status, response.headers ?? {});
    outgoing.end(response.body ?? '');
  }

  server.on('clientError', (error: NodeJS.ErrnoException & { rawPacket?: Buffer }, socket: Socket) => {
    if (error.rawPacket && error.rawPacket.length > 0) {
      log.nonHttpConnection(connectionOf(socket), describeFirstBytes(error.rawPacket), error.code ?? error.message);
      return;
    }
    socket.destroy();
  });

  server.on('upgrade', (incoming: IncomingMessage, socket: Socket) => {
    const target = parseRequestTarget(incoming.url ?? '/', incoming.headers.host);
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
