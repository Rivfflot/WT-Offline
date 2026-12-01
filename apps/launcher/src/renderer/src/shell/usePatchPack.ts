import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActivePatchSet, PackApplyResult, PackCheck } from '@shared/schemas/patch-pack.ts';
import { ipcInvoke, ipcOn } from '../ipc.ts';

export type PackFailure = Extract<PackApplyResult, { ok: false }>['problem'];

export interface PatchPackState {
  /** The patch set builds use; null until the launcher answered. */
  readonly active: ActivePatchSet | null;
  /** The last update check; null before the first. */
  readonly check: PackCheck | null;
  readonly busy: 'checking' | 'applying' | 'reverting' | null;
  /** Why the last install failed, until the next check or install. */
  readonly applyFailure: PackFailure | null;
  readonly checkNow: () => void;
  readonly apply: () => void;
  readonly useBundled: () => void;
}

/**
 * Adaptation pack state for the footer and the About page. Checks once when the window opens if
 * the setting allows; a failed start check stays quiet (the About page shows it).
 */
export function usePatchPack(checkOnStart: boolean, onError: (error: unknown) => void): PatchPackState {
  const [active, setActive] = useState<ActivePatchSet | null>(null);
  const [check, setCheck] = useState<PackCheck | null>(null);
  const [busy, setBusy] = useState<PatchPackState['busy']>(null);
  const [applyFailure, setApplyFailure] = useState<PackFailure | null>(null);
  const startChecked = useRef(false);

  useEffect(() => ipcOn('event:patch-set-changed', setActive), []);
  useEffect(() => {
    ipcInvoke('patches:active').then(setActive).catch(onError);
  }, [onError]);

  const checkNow = useCallback((): void => {
    setBusy('checking');
    setApplyFailure(null);
    ipcInvoke('patches:check')
      .then((result) => {
        setCheck(result);
        setActive(result.active);
      })
      .catch(onError)
      .finally(() => setBusy(null));
  }, [onError]);

  useEffect(() => {
    if (!checkOnStart || startChecked.current) return;
    startChecked.current = true;
    checkNow();
  }, [checkOnStart, checkNow]);

  const apply = useCallback((): void => {
    const version = check?.status === 'available' ? check.latest?.version : undefined;
    if (!version) return;
    setBusy('applying');
    setApplyFailure(null);
    ipcInvoke('patches:apply', { version })
      .then((result) => {
        if (!result.ok) {
          setApplyFailure(result.problem);
          return;
        }
        setActive(result.active);
        setCheck((previous) => (previous ? { ...previous, status: 'up_to_date', active: result.active } : previous));
      })
      .catch(onError)
      .finally(() => setBusy(null));
  }, [check, onError]);

  const useBundled = useCallback((): void => {
    setBusy('reverting');
    ipcInvoke('patches:useBundled')
      .then((result) => {
        setActive(result);
        setCheck(null);
      })
      .catch(onError)
      .finally(() => setBusy(null));
  }, [onError]);

  return { active, check, busy, applyFailure, checkNow, apply, useBundled };
}
