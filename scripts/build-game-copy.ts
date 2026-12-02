/**
 * Development script: build the game copy from the stock files of a game folder.
 *
 *   node scripts/build-game-copy.ts --game <stock game folder> --out <game copy folder> --port <n>
 *                                   --data <local server data folder>
 *                                   [--patches <patch set>]
 *                                   [--native <folder with wto_ws.dll>] [--decal-cache <folder>]
 *                                   [--skip-unavailable] [--verbose]
 *
 * Writes <out>/char.vromfs.bin, <out>/aces.vromfs.bin, <out>/gui.vromfs.bin, <out>/win64/aces.exe
 * and the network hook library the patched executable loads (<out>/win64/wto_ws.dll from --native,
 * built by native/wto-net/build.ps1, and its settings wto_ws.cfg). The stock folder is only read.
 * --data is the folder the local server will run with: the store packs it sells there (its tuning
 * with that folder's overrides) get bundle GUIDs in gui.blk. --decal-cache names the cache/content
 * folder of the player's online installation; it is copied to <out>/cache/content, otherwise
 * char.vromfs.bin gets the placeholder decal index.
 * When a patch is unavailable nothing is written, unless --skip-unavailable is given and none of
 * the unavailable patches is essential (the patcher's essential-features.ts).
 * The patch set (exe, GUI and native definitions) and the hook library default to this
 * repository's patches/ and build/native. The launcher runs the same build at every launch, with the port the player chose.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import type { PatchFailure } from '@wto/exepatch';
import {
  assertWritableCopy,
  buildGameCopy,
  copyPlayerDecalCache,
  NETWORK_HOOK_LIBRARY,
  playerDecalCacheProblem,
  readPlayerDecalIndexFiles,
  readStockGameFiles,
  writeGameCopy,
  type GameCopyBuild,
} from '@wto/patcher';
import { multiVehiclePackIds } from '@wto/server';

const REPOSITORY = fileURLToPath(new URL('..', import.meta.url));
const USAGE = 'usage: build-game-copy.ts --game <stock game folder> --out <game copy folder> --port <n> --data <local server data folder> '
  + '[--patches <patch set>] [--native <folder with wto_ws.dll>] [--decal-cache <folder>] '
  + '[--skip-unavailable] [--verbose]';

function main(): number {
  const { values } = parseArgs({
    options: {
      game: { type: 'string' },
      out: { type: 'string' },
      port: { type: 'string' },
      data: { type: 'string' },
      patches: { type: 'string', default: join(REPOSITORY, 'patches') },
      native: { type: 'string', default: join(REPOSITORY, 'build', 'native') },
      'decal-cache': { type: 'string' },
      'skip-unavailable': { type: 'boolean', default: false },
      verbose: { type: 'boolean', default: false },
    },
  });
  if (!values.game || !values.out || !values.port || !values.data) {
    console.error(USAGE);
    return 2;
  }
  assertWritableCopy(values.game, values.out);
  const decalCache = values['decal-cache'];
  const decalCacheProblem = decalCache === undefined ? undefined : playerDecalCacheProblem(decalCache);
  if (decalCacheProblem) {
    console.error(`--decal-cache: ${decalCacheProblem}; nothing was written`);
    return 1;
  }
  const hookLibraryPath = join(values.native, NETWORK_HOOK_LIBRARY);
  if (!existsSync(hookLibraryPath)) {
    console.error(`${hookLibraryPath} not found (build it with native/wto-net/build.ps1); nothing was written`);
    return 1;
  }

  const decalIndexFiles = decalCache === undefined ? undefined : readPlayerDecalIndexFiles(decalCache);
  const build = buildGameCopy({
    stock: readStockGameFiles(values.game),
    port: Number(values.port),
    patches: values.patches,
    networkHookLibrary: readFileSync(hookLibraryPath),
    multiVehiclePackIds: multiVehiclePackIds(values.data, (line) => console.log(line)),
    placeholderDecals: decalCache === undefined,
    ...(decalIndexFiles ? { decalIndexFiles } : {}),
  });
  report(build, values.verbose);

  const failures = [...build.exePatches.failures, ...build.guiPatches.failures, ...build.nativeModules.failures];
  if (build.blocking.length) {
    console.error(`essential patch(es) unavailable: ${build.blocking.map((failure) => failure.patchId).join(', ')}; nothing was written`);
    return 1;
  }
  if (failures.length && !values['skip-unavailable']) {
    console.error('some patches are unavailable; nothing was written (--skip-unavailable writes the copy without them)');
    return 1;
  }

  for (const path of writeGameCopy(values.out, build.files)) console.log(`wrote ${path}`);
  if (decalCache !== undefined) {
    const copied = copyPlayerDecalCache(decalCache, values.out);
    console.log(`copied the player's web cache to ${copied.copiedTo} (decal indexes: ${copied.decalIndexes.join(', ')})`);
  }
  return 0;
}

function report(build: GameCopyBuild, verbose: boolean): void {
  const { endpoint, charPack } = build;
  const target = `${endpoint.host}:${endpoint.port}`;
  console.log(`exe: ${build.exePatches.applied.length} patch(es) ready, ${build.exePatches.failures.length} unavailable`);
  for (const write of build.exePatches.applied) console.log(`  ready   ${write.patchId} at 0x${write.rva.toString(16)}`);
  reportFailures(build.exePatches.failures);
  console.log(`network.blk: ${charPack.network.addresses.length} address(es) now point to ${target}; ` +
    `environments configured: ${charPack.network.environments.join(', ')}`);
  if (verbose) {
    for (const change of charPack.network.addresses) console.log(`  ${change.path}: ${change.before} -> ${change.after}`);
  }
  console.log(`game_settings.blk: features on for every player: ${charPack.features.join(', ') || '(already on)'}`);
  console.log(`shop.blk: ${charPack.revealedVehicles} hidden vehicles shown in the tech tree`);
  if (charPack.placeholderDecals !== undefined) console.log(`dldata: placeholder textures for ${charPack.placeholderDecals} decals`);
  console.log(`gui.blk: ${build.bundleGuids} offline vehicle pack bundle GUID(s) registered`);
  console.log(`settings.blk: ${build.engineAddresses.length} address(es) now point to ${target}`);
  for (const change of build.engineAddresses) console.log(`  ${change.path}: ${change.before} -> ${change.after}`);
  console.log(`gui.vromfs.bin: ${build.guiPatches.applied.length} GUI patch(es) ready, ${build.guiPatches.failures.length} unavailable`);
  if (verbose) for (const id of build.guiPatches.applied) console.log(`  ready   ${id}`);
  reportFailures(build.guiPatches.failures);
  console.log(`wto_ws.cfg: ${build.nativeModules.available.length} native module(s) ready, ${build.nativeModules.failures.length} unavailable`);
  if (verbose) for (const module of build.nativeModules.available) console.log(`  ready   ${module}`);
  reportFailures(build.nativeModules.failures);
}

function reportFailures(failures: readonly PatchFailure[]): void {
  for (const failure of failures) console.log(`  FAILED  ${failure.patchId}: ${failure.reason}`);
  const features = [...new Set(failures.flatMap((failure) => failure.features))].sort();
  if (failures.length) console.log(`  features affected: ${features.join(', ') || 'none recorded'}`);
}

process.exitCode = main();
