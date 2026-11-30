/**
 * Write a file so that a crash leaves either the old or the new content, never a mix:
 * write a temporary file next to it, flush it to disk, then rename it over the target.
 */
import { randomBytes } from 'node:crypto';
import { closeSync, fsyncSync, mkdirSync, openSync, renameSync, rmSync, writeSync } from 'node:fs';
import { dirname } from 'node:path';

const TRANSIENT_RENAME_ERRORS = new Set(['EPERM', 'EBUSY', 'EACCES']);
const MAX_RENAME_ATTEMPTS = 6;
const WAIT_BUFFER = new Int32Array(new SharedArrayBuffer(4));

export function writeFileAtomic(path: string, content: Uint8Array | string): void {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
  const fd = openSync(temporary, 'w');
  try {
    writeSync(fd, typeof content === 'string' ? Buffer.from(content, 'utf8') : content);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  try {
    renameWithRetry(temporary, path);
  } catch (error) {
    try { rmSync(temporary, { force: true }); } catch { /* ignore cleanup errors */ }
    throw error;
  }
}

function renameWithRetry(source: string, target: string): void {
  for (let attempt = 1; ; attempt += 1) {
    try {
      renameSync(source, target);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (attempt >= MAX_RENAME_ATTEMPTS || !code || !TRANSIENT_RENAME_ERRORS.has(code)) throw error;
      Atomics.wait(WAIT_BUFFER, 0, 0, attempt * 25);
    }
  }
}
