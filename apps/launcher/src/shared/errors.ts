/**
 * Error codes shared by the main process and the window.
 *
 * The main process never produces text meant for the player. It throws an AppError carrying a
 * code and optional parameters; the code crosses IPC inside Error.message (Electron passes only
 * the message of a rejected invoke), and the window shows the translation of `errors.<code>`.
 * The underlying exception goes to the main process log.
 *
 * Dependency-free so the sandboxed preload could import it.
 */

export const APP_ERROR_CODES = [
  /** A bug of ours: a handler returned something its contract does not allow. */
  'internal_error',
  /** The launcher's own settings file could not be written. */
  'settings_write_failed',
  /** A folder the player chose does not exist or cannot be read (params: path). */
  'folder_unreadable',
] as const;

export type AppErrorCode = (typeof APP_ERROR_CODES)[number];
export type AppErrorParams = Readonly<Record<string, string | number>>;

const MARKER = 'wto-app-error:';

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly params: AppErrorParams;

  constructor(code: AppErrorCode, params: AppErrorParams = {}) {
    super(MARKER + JSON.stringify({ code, params }));
    this.name = 'AppError';
    this.code = code;
    this.params = params;
  }
}

/** The code and parameters an AppError put into a message, or null for any other error. */
export function parseAppError(message: string): { code: AppErrorCode; params: AppErrorParams } | null {
  const start = message.indexOf(MARKER);
  if (start === -1) return null;
  try {
    const value = JSON.parse(message.slice(start + MARKER.length)) as { code?: unknown; params?: unknown };
    if (!(APP_ERROR_CODES as readonly unknown[]).includes(value.code)) return null;
    const params = value.params && typeof value.params === 'object' ? (value.params as AppErrorParams) : {};
    return { code: value.code as AppErrorCode, params };
  } catch {
    return null;
  }
}
