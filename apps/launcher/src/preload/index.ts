import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNEL_PREFIXES, IPC_EVENT_PREFIX } from '@shared/ipc/channels.ts';

/**
 * Preload: forwards calls on allowed channels and nothing else. Types are enforced in the window,
 * inputs and outputs are validated in the main process. Runs sandboxed, so it imports only
 * electron and dependency-free shared modules.
 */

function assertInvokeChannel(channel: string): void {
  if (!IPC_CHANNEL_PREFIXES.some((prefix) => channel.startsWith(prefix))) {
    throw new Error(`IPC channel not allowed: ${channel}`);
  }
}

const api = {
  invoke(channel: string, payload?: unknown): Promise<unknown> {
    assertInvokeChannel(channel);
    return ipcRenderer.invoke(channel, payload);
  },

  on(channel: string, listener: (payload: unknown) => void): () => void {
    if (!channel.startsWith(IPC_EVENT_PREFIX)) throw new Error(`IPC event channel not allowed: ${channel}`);
    const wrapped = (_event: unknown, payload: unknown): void => listener(payload);
    ipcRenderer.on(channel, wrapped);
    return () => ipcRenderer.removeListener(channel, wrapped);
  },
};

export type PreloadApi = typeof api;

contextBridge.exposeInMainWorld('wto', api);
