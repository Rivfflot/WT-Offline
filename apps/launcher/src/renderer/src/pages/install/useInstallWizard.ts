import { useEffect, useState } from 'react';
import type { FolderSize, GameFolderInspection, InstallProgress, InstallRecord, InstallRequest, PatchCheck } from '@shared/schemas/install.ts';
import { ipcInvoke, ipcOn } from '../../ipc.ts';
import { useErrorMessage } from '../../useErrorMessage.ts';
import { checkUsable } from './CheckStep.tsx';
import { methodUsable, type MethodChoice } from './MethodStep.tsx';
import { sourceUsable } from './SourceStep.tsx';

export const WIZARD_STEPS = ['source', 'method', 'data', 'check', 'installing'] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

const NO_CHOICE: MethodChoice = { method: 'copy', target: null, steamConfirmed: false };

interface WizardOptions {
  readonly defaultDataPath: string;
  readonly onInstalled: (record: InstallRecord) => void;
}

/**
 * The install wizard's state and actions. The window shows it in three places: the step list in
 * the side panel, the current step in the main area, and back / next in the bottom bar. The work
 * is done by the main process over IPC.
 */
export function useInstallWizard({ defaultDataPath, onInstalled }: WizardOptions) {
  const { message, report, clear } = useErrorMessage();
  const [active, setActive] = useState(false);
  const [step, setStep] = useState<WizardStep>('source');
  const [source, setSource] = useState<GameFolderInspection | null>(null);
  const [sourceSize, setSourceSize] = useState<FolderSize | null>(null);
  const [choice, setChoice] = useState<MethodChoice>(NO_CHOICE);
  const [dataPath, setDataPath] = useState(defaultDataPath);
  const [check, setCheck] = useState<PatchCheck | null>(null);
  const [missingAccepted, setMissingAccepted] = useState(false);
  const [progress, setProgress] = useState<InstallProgress | null>(null);
  const [cancelling, setCancelling] = useState(false);

  // The size of the installation decides whether a target drive has room; measure it once per source.
  useEffect(() => {
    setSourceSize(null);
    if (!sourceUsable(source)) return;
    let current = true;
    ipcInvoke('install:measureFolder', { path: source.path })
      .then((size) => current && setSourceSize(size))
      .catch((error: unknown) => current && report(error));
    return () => {
      current = false;
    };
  }, [source, report]);

  // The check runs every time the step is entered: the choices before it may have changed.
  useEffect(() => {
    if (!active || step !== 'check' || !sourceUsable(source)) return;
    let current = true;
    setCheck(null);
    setMissingAccepted(false);
    ipcInvoke('install:checkPatches', { gamePath: source.path, dataPath })
      .then((result) => current && setCheck(result))
      .catch((error: unknown) => {
        if (!current) return;
        report(error);
        setStep('data');
      });
    return () => {
      current = false;
    };
  }, [active, step, source, dataPath, report]);

  useEffect(() => ipcOn('event:install-progress', setProgress), []);

  const start = (): void => {
    clear();
    setStep('source');
    setActive(true);
  };

  const chooseSource = (found: GameFolderInspection | null): void => {
    setSource(found);
    setChoice(NO_CHOICE);
  };

  const install = (): void => {
    if (!sourceUsable(source)) return;
    const choices = { dataPath, steamLibraryConfirmed: choice.steamConfirmed, missingFeaturesAccepted: missingAccepted };
    const request: InstallRequest = choice.method === 'copy'
      ? { method: 'copy', sourcePath: source.path, copyPath: choice.target!.path, ...choices }
      : { method: 'in-place', gamePath: source.path, ...choices };
    clear();
    setProgress(null);
    setCancelling(false);
    setStep('installing');
    ipcInvoke('install:start', request)
      .then((record) => {
        setActive(false);
        onInstalled(record);
      })
      .catch((error: unknown) => {
        report(error);
        setStep('check');
      });
  };

  const canGoOn = ((): boolean => {
    switch (step) {
      case 'source': return sourceUsable(source);
      case 'method': return sourceUsable(source) && methodUsable(source, sourceSize, choice);
      case 'data': return dataPath.length > 0;
      case 'check': return checkUsable(check, missingAccepted);
      case 'installing': return false;
    }
  })();

  const index = WIZARD_STEPS.indexOf(step);

  const back = (): void => {
    clear();
    if (index === 0) setActive(false);
    else setStep(WIZARD_STEPS[index - 1]!);
  };

  const next = (): void => {
    if (!canGoOn) return;
    clear();
    if (step === 'check') install();
    else setStep(WIZARD_STEPS[index + 1]!);
  };

  const cancel = (): void => {
    setCancelling(true);
    ipcInvoke('install:cancel').catch(report);
  };

  return {
    active, step, index, source, sourceSize, choice, dataPath, check, missingAccepted, progress, cancelling, message, canGoOn,
    start, back, next, cancel, report, chooseSource, setChoice, setDataPath, setMissingAccepted,
  };
}

export type InstallWizard = ReturnType<typeof useInstallWizard>;
