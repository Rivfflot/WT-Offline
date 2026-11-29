import { spawn } from 'node:child_process';
import { lstat, readFile, realpath, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { app } from 'electron';
import { z } from 'zod';
import { HEALTH_PATH } from '@wto/server';
import { AppError } from '@shared/errors.ts';
import { forwardProcessOutput } from './process-output.ts';

const Configuration = z.object({
  lab: z.string().min(1),
  copy: z.string().min(1),
  port: z.number().int().min(1).max(65535),
  labUser: z.literal('wto-lab'),
});
const Status = z.object({
  state: z.string(),
  message: z.string(),
  guardExitCode: z.number().nullable().optional(),
});
const Health = z.object({ app: z.literal('wto-server'), pid: z.number() });

export interface Lab {
  readonly installPath: string;
  readonly copyPath: string;
  readonly controlPath: string;
  readonly port: number;
}

export async function readInstalledLab(): Promise<Lab> {
  if (app.isPackaged || process.platform !== 'win32') throw new AppError('launch_lab_required');
  const programData = process.env['ProgramData'];
  if (!programData) throw new AppError('launch_lab_missing');
  const installPath = join(programData, 'WTOffline-lab');
  try {
    const config = Configuration.parse(JSON.parse(await readFile(join(installPath, 'lab.json'), 'utf8')));
    const root = await realpath(config.lab);
    const copyPath = await realpath(resolve(root, config.copy));
    const relation = relative(root, copyPath);
    if (!isAbsolute(config.lab) || !relation || relation.startsWith('..') || isAbsolute(relation)) {
      throw new Error('The game copy is outside the lab.');
    }
    const executableFolder = await realpath(join(copyPath, 'win64'));
    if (relative(copyPath, executableFolder).toLowerCase() !== 'win64') {
      throw new Error('The lab executable folder points outside the copy.');
    }
    const controlPath = await realpath(join(root, 'automation'));
    if (relative(root, controlPath).toLowerCase() !== 'automation') {
      throw new Error('The lab control folder points outside the lab.');
    }
    for (const name of ['Run-GuardedGame.ps1', 'WtoNetworkGuard.exe']) {
      if (!(await lstat(join(installPath, name))).isFile()) throw new Error(`Missing lab file: ${name}`);
    }
    return { installPath, copyPath, controlPath, port: config.port };
  } catch (error) {
    console.warn('[lab] the installed automation is unavailable:', error);
    throw new AppError('launch_lab_missing');
  }
}

export function labStatusUrl(port: number): string {
  return `http://127.0.0.1:${port}${HEALTH_PATH}`;
}

async function readStatus(lab: Lab): Promise<z.output<typeof Status> | null> {
  try {
    return Status.parse(JSON.parse(await readFile(join(lab.controlPath, 'status.json'), 'utf8')));
  } catch {
    return null;
  }
}

async function isReady(port: number, pid: number): Promise<boolean> {
  try {
    const response = await fetch(labStatusUrl(port), { signal: AbortSignal.timeout(900) });
    return response.ok && Health.parse(await response.json()).pid === pid;
  } catch {
    return false;
  }
}

async function stopGame(lab: Lab): Promise<void> {
  await writeFile(join(lab.controlPath, 'stop-request'), '', { flag: 'wx' }).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'EEXIST') throw error;
  });
}

type LabPhase = 'starting-server' | 'starting-game' | 'running' | 'server-exited';

/** The installed guard owns the game process and observes the stop request. */
export async function runLab(
  lab: Lab,
  stockPath: string,
  dataPath: string,
  signal: AbortSignal,
  publish: (phase: LabPhase) => void,
): Promise<void> {
  signal.throwIfAborted();
  const repository = resolve(app.getAppPath(), '..', '..');
  const child = spawn('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
    '-File', join(repository, 'tools', 'lab', 'Start-LabTest.ps1'),
    '-SkipBuild', '-Stock', stockPath, '-Data', dataPath, '-Install', lab.installPath,
  ], { cwd: repository, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });

  let serverPid: number | null = null;
  let running = false;
  let processClosed = false;
  let serverExited = false;
  let occupied = false;
  let failures = 0;
  let checking = false;
  let stopSent = false;

  const requestStop = (): void => {
    if (!running || stopSent || processClosed) return;
    stopSent = true;
    void stopGame(lab).catch((error: unknown) => {
      stopSent = false;
      console.error('[lab] could not request a guarded stop:', error);
    });
  };
  const observe = (line: string): void => {
    if (/Port \d+ is already in use\./.test(line)) occupied = true;
    const ready = /^\[WTO lab test\] Local server pid (\d+) listening/.exec(line);
    if (ready) {
      serverPid = Number(ready[1]);
      publish('starting-game');
    }
    if (line.startsWith('[WTO lab test] Game running (pid ')) {
      running = true;
      publish('running');
      if (signal.aborted) requestStop();
    }
    if (line.startsWith('[WTO lab test] Run ')) running = false;
  };
  forwardProcessOutput(child.stdout, 'lab', 'info', observe);
  forwardProcessOutput(child.stderr, 'lab', 'error', observe);
  publish('starting-server');
  signal.addEventListener('abort', requestStop, { once: true });
  const interval = setInterval(() => {
    if (!running || !serverPid || processClosed || checking) return;
    if (signal.aborted || serverExited) {
      requestStop();
      return;
    }
    checking = true;
    void isReady(lab.port, serverPid).then((ready) => {
      if (!running || processClosed) return;
      failures = ready ? 0 : failures + 1;
      if (failures < 3) return;
      serverExited = true;
      publish('server-exited');
      requestStop();
    }).finally(() => { checking = false; });
  }, 1000);

  try {
    const code = await new Promise<number | null>((done, fail) => {
      child.once('error', fail);
      child.once('close', done);
    });
    processClosed = true;
    if (signal.aborted) return;
    if (occupied) throw new AppError('launch_port_busy');
    if (serverExited) throw new AppError('launch_server_exited');
    const status = serverPid === null ? null : await readStatus(lab);
    if (code !== 0 || status?.state !== 'finished' || (status.guardExitCode ?? 0) !== 0 ||
      status.message.startsWith('EXTERNAL TCP CONNECTION')) {
      throw new AppError('launch_lab_failed');
    }
  } finally {
    processClosed = true;
    clearInterval(interval);
    signal.removeEventListener('abort', requestStop);
  }
}
