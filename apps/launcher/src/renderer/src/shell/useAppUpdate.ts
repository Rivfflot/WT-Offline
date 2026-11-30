import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppUpdateCheck, AppUpdateProgress } from '@shared/schemas/app-update.ts';
import { AppIpcError, ipcInvoke, ipcOn } from '../ipc.ts';

export function useAppUpdate(supported: boolean, checkOnStart: boolean, onError: (error: unknown) => void) {
  const [check, setCheck] = useState<AppUpdateCheck | null>(null);
  const [progress, setProgress] = useState<AppUpdateProgress | null>(null);
  const [busy, setBusy] = useState<'checking' | 'downloading' | 'installing' | null>(null);
  const started = useRef(false);

  useEffect(() => ipcOn('event:app-update-progress', setProgress), []);

  const checkNow = useCallback(() => {
    setBusy('checking');
    ipcInvoke('updates:check').then(setCheck).catch(onError).finally(() => setBusy(null));
  }, [onError]);

  useEffect(() => {
    if (!supported || !checkOnStart || started.current) return;
    started.current = true;
    checkNow();
  }, [supported, checkOnStart, checkNow]);

  const download = (version: string): void => {
    setProgress(null);
    setBusy('downloading');
    ipcInvoke('updates:download', { version }).then(setCheck).catch(onError).finally(() => setBusy(null));
  };

  const install = (version: string): void => {
    setBusy('installing');
    ipcInvoke('updates:install', { version }).catch((error: unknown) => {
      if (error instanceof AppIpcError && error.code === 'app_update_installer_invalid') {
        setCheck((previous) => previous?.status === 'available' ? { ...previous, ready: false } : previous);
      }
      onError(error);
    }).finally(() => setBusy(null));
  };

  return { supported, check, progress, busy, checkNow, download, install };
}

export type AppUpdateState = ReturnType<typeof useAppUpdate>;
