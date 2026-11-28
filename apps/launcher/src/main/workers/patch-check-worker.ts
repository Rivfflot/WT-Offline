/**
 * Utility process: build the game copy in memory and report which patches fit, writing nothing.
 * The build parses a 130 MB executable and three data packs, which would stall the window if it
 * ran in the main process. One request per process; the main process ends it after the reply.
 */
import { readFileSync } from 'node:fs';
import type { MessageEvent } from 'electron';
import { buildGameCopy, ESSENTIAL_FEATURES, readStockGameFiles } from '@wto/patcher';
import { multiVehiclePackIds } from '@wto/server';
import type { PatchCheck } from '@shared/schemas/install.ts';
import type { PatchCheckReply, PatchCheckRequest } from './patch-check-protocol.ts';

/** Any valid port: the port does not decide which patches fit. */
const CHECK_PORT = 47000;

process.parentPort.once('message', (event: MessageEvent) => {
  let reply: PatchCheckReply;
  try {
    reply = { ok: true, check: checkPatches(event.data as PatchCheckRequest) };
  } catch (error) {
    reply = { ok: false, error: error instanceof Error ? (error.stack ?? error.message) : String(error) };
  }
  process.parentPort.postMessage(reply);
});

function checkPatches(request: PatchCheckRequest): PatchCheck {
  const build = buildGameCopy({
    stock: readStockGameFiles(request.stockFolder),
    port: CHECK_PORT,
    exePatches: request.exePatches,
    guiPatches: request.guiPatches,
    networkHookLibrary: readFileSync(request.networkHookLibrary),
    multiVehiclePackIds: multiVehiclePackIds(request.dataFolder, () => undefined),
    placeholderDecals: true,
  });
  const failures = [...build.exePatches.failures, ...build.guiPatches.failures];
  return {
    exePatchesReady: build.exePatches.applied.length,
    guiPatchesReady: build.guiPatches.applied.length,
    unavailable: failures.map((failure) => ({
      patchId: failure.patchId,
      features: [...failure.features],
      reason: failure.reason,
      essential: failure.features.some((feature) => ESSENTIAL_FEATURES.has(feature)),
    })),
  };
}
