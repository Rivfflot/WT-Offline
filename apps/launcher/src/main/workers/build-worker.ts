import { readFileSync, realpathSync } from 'node:fs';
import { relative } from 'node:path';
import type { MessageEvent } from 'electron';
import { assertWritableCopy, buildGameCopy, copyPlayerDecalCache, playerDecalCacheProblem, readPlayerDecalIndexFiles, readStockGameFiles, writeGameCopy, type GameCopyFile } from '@wto/patcher';
import { multiVehiclePackIds } from '@wto/server';
import type { BuildCommand, BuildReply, BuildRequest } from './build-protocol.ts';

let prepared: {
  readonly request: BuildRequest;
  readonly files: readonly GameCopyFile[];
  readonly decalCache: string | undefined;
} | null = null;

function checkBuildLocation({ stockPath, copyPath, steamLibraryConfirmed }: BuildRequest): void {
  if (relative(copyPath, realpathSync(copyPath)) !== '') throw new Error('The copy path changed during the build.');
  assertWritableCopy(stockPath, copyPath, { steamLibraryConfirmed });
}

function send(reply: BuildReply): void {
  process.parentPort.postMessage(reply);
}

function importedDecals(path: string | undefined): string | undefined {
  if (!path) return undefined;
  try {
    const imported = realpathSync(path);
    if (relative(path, imported) === '' && !playerDecalCacheProblem(imported)) return imported;
  } catch (error) {
    console.warn('[build] the imported decal cache is unavailable:', error);
  }
  return undefined;
}

function build(request: BuildRequest): void {
  checkBuildLocation(request);
  const decalCache = importedDecals(request.decalCache);
  const decalIndexFiles = decalCache ? readPlayerDecalIndexFiles(decalCache) : undefined;
  const result = buildGameCopy({
    stock: readStockGameFiles(request.stockPath),
    patches: request.patches,
    networkHookLibrary: readFileSync(request.networkHookLibrary),
    port: request.port,
    multiVehiclePackIds: multiVehiclePackIds(request.dataPath, console.info),
    placeholderDecals: decalCache === undefined,
    ...(decalIndexFiles ? { decalIndexFiles } : {}),
    hookLogging: request.hookLogging,
  });
  const unavailable = [...result.exePatches.failures, ...result.guiPatches.failures, ...result.nativeModules.failures];
  const accepted = new Set(request.acceptedUnavailable);
  if (result.blocking.length > 0 || unavailable.some((failure) => !accepted.has(failure.patchId))) {
    console.error('[build] the copy has unaccepted or essential failures:', unavailable);
    send({ kind: 'failed', error: 'launch_build_unavailable' });
    return;
  }
  prepared = { request, files: result.files, decalCache };
  send({ kind: 'prepared', total: prepared.files.length });
}

process.parentPort.on('message', (event: MessageEvent) => {
  const command = event.data as BuildCommand;
  try {
    if (command.kind === 'build') {
      build(command);
      return;
    }
    if (!prepared) throw new Error('No build is ready to write.');
    const { request, files, decalCache } = prepared;
    prepared = null;
    checkBuildLocation(request);
    const { copyPath } = request;
    if (decalCache) copyPlayerDecalCache(decalCache, copyPath);
    for (const [index, file] of files.entries()) {
      writeGameCopy(copyPath, [file]);
      send({ kind: 'progress', written: index + 1, total: files.length, file: file.path });
    }
    send({ kind: 'written' });
  } catch (error) {
    console.error('[build] preparing the game copy failed:', error);
    send({ kind: 'failed', error: 'launch_build_failed' });
  }
});
