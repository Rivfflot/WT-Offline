import { createHash } from 'node:crypto';
import { createReadStream, type BigIntStats } from 'node:fs';
import { link, lstat } from 'node:fs/promises';
import { AppError } from '@shared/errors.ts';

export type ResourceMatchResult =
  | { readonly status: 'already-linked'; readonly copyStamp: BigIntStats; readonly sourceStamp: BigIntStats }
  | { readonly status: 'matched'; readonly copyStamp: BigIntStats; readonly sourceStamp: BigIntStats }
  | { readonly status: 'mismatch' };

export async function fileHash(path: string, signal: AbortSignal): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path, { signal })) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

export async function statFile(path: string): Promise<BigIntStats | null> {
  return lstat(path, { bigint: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
}

/** Capture the file identity of a stock asset right before hardlinking it. */
export async function statHardlinkResource(
  path: string,
  expectedBytes: number,
  signal: AbortSignal,
): Promise<BigIntStats | null> {
  signal.throwIfAborted();
  const stats = await statFile(path);
  if (!stats?.isFile() || stats.size !== BigInt(expectedBytes)) return null;
  return stats;
}

/**
 * Verify that an existing copy file and stock file have identical contents before replacing the
 * copy file with a hard link. Already-linked pairs return immediately without re-hashing.
 */
export async function verifyMatchingResource(
  copyPath: string,
  sourcePath: string,
  expectedBytes: number,
  signal: AbortSignal,
): Promise<ResourceMatchResult> {
  signal.throwIfAborted();
  const [copyBefore, sourceBefore] = await Promise.all([statFile(copyPath), statFile(sourcePath)]);
  const size = BigInt(expectedBytes);
  if (!copyBefore?.isFile() || !sourceBefore?.isFile() || copyBefore.size !== size || sourceBefore.size !== size) {
    return { status: 'mismatch' };
  }
  if (sameResource(copyBefore, sourceBefore)) {
    return { status: 'already-linked', copyStamp: copyBefore, sourceStamp: sourceBefore };
  }
  const [copyHash, sourceHash] = await Promise.all([fileHash(copyPath, signal), fileHash(sourcePath, signal)]);
  const [copyAfter, sourceAfter] = await Promise.all([statFile(copyPath), statFile(sourcePath)]);
  if (!copyAfter || !sourceAfter || !sameResource(copyBefore, copyAfter) || !sameResource(sourceBefore, sourceAfter)) {
    throw new AppError('hardlink_file_changed');
  }
  return copyHash === sourceHash
    ? { status: 'matched', copyStamp: copyAfter, sourceStamp: sourceAfter }
    : { status: 'mismatch' };
}

export function sameInode(left: BigIntStats, right: BigIntStats): boolean {
  return left.isFile() && right.isFile() && left.dev === right.dev && left.ino === right.ino;
}

export function sameResource(left: BigIntStats, right: BigIntStats): boolean {
  return sameIdentityAndContents(left, right) && left.ctimeNs === right.ctimeNs;
}

export async function linkVerifiedResource(source: string, target: string, verified: BigIntStats): Promise<BigIntStats> {
  if (!sameResource(verified, await lstat(source, { bigint: true }))) throw new AppError('hardlink_file_changed');
  await link(source, target);
  // Linking may change ctime. The inode, contents and modification time must stay the same.
  const linked = await lstat(target, { bigint: true });
  if (!sameIdentityAndContents(verified, linked)) throw new AppError('hardlink_file_changed');
  return linked;
}

function sameIdentityAndContents(left: BigIntStats, right: BigIntStats): boolean {
  return right.isFile() && left.dev === right.dev && left.ino === right.ino &&
    left.size === right.size && left.mtimeNs === right.mtimeNs;
}
