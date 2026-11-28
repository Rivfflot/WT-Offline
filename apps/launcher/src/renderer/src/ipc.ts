import { parseAppError, type AppErrorCode, type AppErrorParams } from '@shared/errors.ts';
import type { IpcChannel, IpcEventChannel, IpcEventPayload, IpcInput, IpcOutput } from '@shared/ipc/contract.ts';

/**
 * Typed IPC on the window side.
 *   const settings = await ipcInvoke('settings:get');
 *   const off = ipcOn('event:settings-changed', (settings) => ...);
 * An AppError thrown in the main process arrives here as an AppIpcError with its code, which the
 * window translates through `errors.<code>`.
 */

export class AppIpcError extends Error {
  readonly code: AppErrorCode;
  readonly params: AppErrorParams;

  constructor(code: AppErrorCode, params: AppErrorParams) {
    super(code);
    this.name = 'AppIpcError';
    this.code = code;
    this.params = params;
  }
}

export async function ipcInvoke<C extends IpcChannel>(
  channel: C,
  ...args: IpcInput<C> extends void ? [] : [input: IpcInput<C>]
): Promise<IpcOutput<C>> {
  try {
    return (await window.wto.invoke(channel, args[0])) as IpcOutput<C>;
  } catch (error) {
    const appError = error instanceof Error ? parseAppError(error.message) : null;
    if (appError) throw new AppIpcError(appError.code, appError.params);
    throw error;
  }
}

export function ipcOn<C extends IpcEventChannel>(channel: C, listener: (payload: IpcEventPayload<C>) => void): () => void {
  return window.wto.on(channel, listener as (payload: unknown) => void);
}
