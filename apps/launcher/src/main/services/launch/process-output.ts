import { createInterface } from 'node:readline';

/** Preserve complete lines when a process splits or combines them across writes. */
export function forwardProcessOutput(
  stream: NodeJS.ReadableStream | null,
  prefix: string,
  level: 'info' | 'error',
  onLine?: (line: string) => void,
): void {
  if (!stream) return;
  const reader = createInterface({ input: stream, crlfDelay: Infinity, terminal: false });
  reader.on('line', (line) => {
    console[level](`[${prefix}] ${line}`);
    onLine?.(line);
  });
}
