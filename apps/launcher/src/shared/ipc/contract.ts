import { z } from 'zod';
import { FolderSizeSchema, GameFolderInspectionSchema, TargetFolderInspectionSchema } from '../schemas/install.ts';
import { SettingsPatchSchema, SettingsSchema } from '../schemas/settings.ts';

/**
 * The IPC contract: every renderer → main call and every main → renderer event, with the
 * schemas of what goes in and what comes out. The main process validates both sides when it
 * registers a handler; the window derives its types from here. No channel name is written as
 * a bare string anywhere else.
 */

export const ipcContract = {
  'app:getInfo': {
    input: z.void(),
    output: z.object({
      version: z.string(),
      electron: z.string(),
      /** The operating system's preferred language, as Electron reports it (e.g. "zh-CN"). */
      systemLocale: z.string(),
      userDataPath: z.string(),
    }),
  },
  'dialog:pickFolder': {
    /** The dialog title, already translated by the window. */
    input: z.object({ title: z.string().optional() }),
    /** The chosen folder, or null when the player cancelled. */
    output: z.object({ path: z.string().nullable() }),
  },
  'install:inspectGameFolder': {
    input: z.object({ path: z.string().min(1) }),
    output: GameFolderInspectionSchema,
  },
  'install:inspectTargetFolder': {
    input: z.object({ path: z.string().min(1), stockPath: z.string().min(1) }),
    output: TargetFolderInspectionSchema,
  },
  'install:measureFolder': {
    input: z.object({ path: z.string().min(1) }),
    output: FolderSizeSchema,
  },
  'settings:get': {
    input: z.void(),
    output: SettingsSchema,
  },
  'settings:update': {
    input: SettingsPatchSchema,
    output: SettingsSchema,
  },
} as const;

export const ipcEvents = {
  'event:settings-changed': SettingsSchema,
} as const;

export type IpcChannel = keyof typeof ipcContract;
export type IpcInput<C extends IpcChannel> = z.input<(typeof ipcContract)[C]['input']>;
export type IpcOutput<C extends IpcChannel> = z.output<(typeof ipcContract)[C]['output']>;
export type IpcParsedInput<C extends IpcChannel> = z.output<(typeof ipcContract)[C]['input']>;

export type IpcEventChannel = keyof typeof ipcEvents;
export type IpcEventPayload<C extends IpcEventChannel> = z.output<(typeof ipcEvents)[C]>;
