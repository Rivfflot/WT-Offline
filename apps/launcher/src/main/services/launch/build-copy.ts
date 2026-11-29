import { join } from 'node:path';
import { utilityProcess } from 'electron';
import { AppError } from '@shared/errors.ts';
import type { BuildReply, BuildRequest } from '../../workers/build-protocol.ts';
import { forwardProcessOutput } from './process-output.ts';

export async function buildCopy(
  request: BuildRequest,
  signal: AbortSignal,
  progress: (written: number, total: number, file?: string) => void,
): Promise<void> {
  signal.throwIfAborted();
  const worker = utilityProcess.fork(join(import.meta.dirname, 'build-worker.js'), [], {
    serviceName: 'WTOffline game build',
    stdio: 'pipe',
  });
  forwardProcessOutput(worker.stdout, 'build', 'info');
  forwardProcessOutput(worker.stderr, 'build', 'error');
  let writing = false;
  const abort = (): void => {
    // Once writes begin, finish the generation before accepting a retry.
    if (!writing) worker.kill();
  };

  try {
    await new Promise<void>((resolve, reject) => {
      worker.once('exit', (code) => {
        console.warn('[build] utility process exited:', code);
        reject(signal.aborted ? signal.reason : new AppError('launch_build_failed'));
      });
      worker.on('message', (reply: BuildReply) => {
        switch (reply.kind) {
          case 'prepared':
            if (signal.aborted) {
              reject(signal.reason);
              break;
            }
            progress(0, reply.total);
            writing = true;
            worker.postMessage({ kind: 'write' });
            break;
          case 'progress':
            progress(reply.written, reply.total, reply.file);
            break;
          case 'written':
            resolve();
            break;
          case 'failed':
            reject(new AppError(reply.error));
            break;
        }
      });
      signal.addEventListener('abort', abort, { once: true });
      worker.postMessage(request);
    });
    signal.throwIfAborted();
  } finally {
    signal.removeEventListener('abort', abort);
    worker.removeAllListeners('exit');
    worker.kill();
  }
}
