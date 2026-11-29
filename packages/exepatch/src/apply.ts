/**
 * Write a verified plan into a copy of the executable's bytes. The bytes seen when planning are
 * checked again right before each write, so a plan made against other bytes is refused instead
 * of landing half applied. The input is never modified.
 */
import { formatBytes } from './byte-pattern.ts';
import { VerifyError } from './errors.ts';
import type { PlannedWrite } from './plan.ts';

export function applyWrites(data: Uint8Array, writes: readonly PlannedWrite[]): Uint8Array {
  const patched = Uint8Array.from(data);
  for (const write of [...writes].sort((left, right) => left.fileOffset - right.fileOffset)) {
    const actual = patched.subarray(write.fileOffset, write.fileOffset + write.original.length);
    if (!Buffer.from(actual).equals(write.original)) {
      throw new VerifyError(`${write.patchId}: bytes at file offset 0x${write.fileOffset.toString(16)} are ${formatBytes(actual)}, ` +
        `expected ${formatBytes(write.original)}; nothing was written`);
    }
    patched.set(write.payload, write.fileOffset);
  }
  return patched;
}
