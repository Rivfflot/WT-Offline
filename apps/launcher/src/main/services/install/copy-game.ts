import { createReadStream, createWriteStream, type BigIntStats } from 'node:fs';
import { lstat, mkdir, readdir, rm, utimes } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { AppError } from '@shared/errors.ts';
import { linkVerifiedResource, sameResource } from './hardlink-files.ts';

/**
 * Copy a War Thunder installation into a new or empty folder (install method "copy"). The stock
 * folder is only read. Nothing in the target is overwritten (the target was checked to be empty).
 */

/**
 * Top-level folders of an installation that hold player-generated data or user content from
 * playing online, not the stock client itself: logs, the web content cache, replays, screenshots,
 * and user missions, skins and sights. The offline copy does not take the online game's data; the
 * game creates these folders again when it needs them.
 */
export const PLAYER_DATA_FOLDERS = new Set([
  '.game_logs',
  'cache',
  'replays',
  'screenshots',
  'usermissions',
  'userskins',
  'usersights',
]);
/**
 * Top-level folders ignored when scanning a stock source in addition to player data:
 * official launcher/updater logs and obsolete files, the War Thunder CDK toolkit, and any stray
 * offline backup directory.
 */
const SKIPPED_SOURCE_FOLDERS = new Set([
  ...PLAYER_DATA_FOLDERS,
  '.gaijin_updater_logs',
  '.launcher_log',
  '.obsolete',
  '.start_app_logs',
  'warthundercdk',
  'wtoffline',
]);

interface CopyEntry {
  readonly relativePath: string;
  readonly bytes: number;
  readonly modifiedAt: number;
}

export interface CopyPlan {
  readonly files: readonly CopyEntry[];
  readonly folders: readonly string[];
  readonly totalBytes: number;
}

export interface CopyProgress {
  readonly doneBytes: number;
  readonly doneFiles: number;
}

/** Every file and folder to copy, relative to `source`. Links and junctions are not followed. */
export async function planCopy(source: string): Promise<CopyPlan> {
  const files: CopyEntry[] = [];
  const folders: string[] = [];
  let totalBytes = 0;
  const pending = [source];
  while (pending.length) {
    const folder = pending.pop()!;
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (folder === source && SKIPPED_SOURCE_FOLDERS.has(entry.name.toLowerCase())) continue;
      if (entry.isDirectory()) {
        folders.push(relative(source, path));
        pending.push(path);
      } else if (entry.isFile()) {
        const { size, mtimeMs } = await lstat(path);
        files.push({ relativePath: relative(source, path), bytes: size, modifiedAt: mtimeMs });
        totalBytes += size;
      }
    }
  }
  return { files, folders, totalBytes };
}

/** How many files are copied at the same time; enough to keep a disk busy without thrashing it. */
const PARALLEL_COPIES = 4;

/**
 * Copies the planned files in chunks, so progress moves with every chunk and an abort of
 * `signal` stops even a multi-gigabyte data pack at once (then the abort reason is thrown).
 * Never overwrites a file in `target`.
 */
export async function copyPlannedFiles(
  source: string,
  target: string,
  plan: CopyPlan,
  signal: AbortSignal,
  onProgress: (progress: CopyProgress) => void,
  hardlinks?: ReadonlyMap<string, BigIntStats>,
): Promise<void> {
  await mkdir(target, { recursive: true });
  for (const folder of plan.folders) await mkdir(join(target, folder), { recursive: true });
  const linkedTargets = hardlinks ? new Map<string, BigIntStats>() : undefined;
  let next = 0;
  let doneBytes = 0;
  let doneFiles = 0;
  const countBytes = (): Transform => new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      doneBytes += chunk.length;
      onProgress({ doneBytes, doneFiles });
      callback(null, chunk);
    },
  });
  // One failing copy stops the others, and this returns only once all of them have stopped, so a
  // caller cleaning up after an error never races a copy still writing.
  const stop = new AbortController();
  const stopSignal = AbortSignal.any([signal, stop.signal]);
  const copyNext = async (): Promise<void> => {
    try {
      while (next < plan.files.length) {
        stopSignal.throwIfAborted();
        const file = plan.files[next++]!;
        const from = join(source, file.relativePath);
        const to = join(target, file.relativePath);
        const verified = hardlinks?.get(file.relativePath);
        if (verified) {
          const linked = await linkVerifiedResource(from, to, verified);
          linkedTargets?.set(to, linked);
          doneBytes += file.bytes;
        } else {
          await pipeline(
            createReadStream(from),
            countBytes(),
            // 'wx': fail instead of overwriting a file that is already there.
            createWriteStream(to, { flags: 'wx' }),
            { signal: stopSignal },
          );
          const modified = new Date(file.modifiedAt);
          await utimes(to, modified, modified);
        }
        doneFiles += 1;
        onProgress({ doneBytes, doneFiles });
      }
    } catch (error) {
      stop.abort(error);
      throw error;
    }
  };
  const results = await Promise.allSettled(Array.from({ length: PARALLEL_COPIES }, copyNext));
  const failed = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
  if (failed) throw failed.reason;
  if (linkedTargets) {
    for (const [path, stamp] of linkedTargets) {
      signal.throwIfAborted();
      if (!sameResource(stamp, await lstat(path, { bigint: true }))) throw new AppError('hardlink_file_changed');
    }
  }
}

/**
 * Removes what an interrupted copy left in `target`. Only for a target that was new or empty
 * when the copy started, so everything in it came from the copy.
 */
export async function removeInterruptedCopy(target: string, targetExisted: boolean): Promise<void> {
  if (!targetExisted) {
    await rm(target, { recursive: true, force: true });
    return;
  }
  for (const entry of await readdir(target)) await rm(join(target, entry), { recursive: true, force: true });
}
