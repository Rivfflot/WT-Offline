import { BrowserWindow, ipcMain, type WebContents } from 'electron';
import { AppError } from '@shared/errors.ts';
import {
  ipcContract,
  ipcEvents,
  type IpcChannel,
  type IpcEventChannel,
  type IpcEventPayload,
  type IpcOutput,
  type IpcParsedInput,
} from '@shared/ipc/contract.ts';

/**
 * Typed IPC on the main side.
 * handle(): registers the handler of a contract channel; its input and its output are validated
 *           against the contract.
 * broadcast(): sends a contract event to every window, validated the same way.
 */

export function handle<C extends IpcChannel>(
  channel: C,
  handler: (input: IpcParsedInput<C>, sender: WebContents) => Promise<IpcOutput<C>> | IpcOutput<C>,
): void {
  ipcMain.handle(channel, async (event, rawInput: unknown) => {
    const schema = ipcContract[channel];
    const input = schema.input.parse(rawInput) as IpcParsedInput<C>;
    const result = await handler(input, event.sender);
    // An output that breaks the contract is our bug. Keep the details in the log and give the
    // window a code it can show.
    const checked = schema.output.safeParse(result);
    if (!checked.success) {
      console.error(`[ipc] ${channel} returned an unexpected shape:`, checked.error.issues);
      throw new AppError('internal_error', { detail: channel });
    }
    return checked.data;
  });
}

export function broadcast<C extends IpcEventChannel>(channel: C, payload: IpcEventPayload<C>): void {
  const checked = ipcEvents[channel].parse(payload);
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send(channel, checked);
}
