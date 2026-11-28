import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FolderSize, GameFolderInspection, InstallProgress, InstallRecord, InstallRequest, PatchCheck } from '@shared/schemas/install.ts';
import { ipcInvoke, ipcOn } from '../../ipc.ts';
import { useErrorMessage } from '../../useErrorMessage.ts';
import { CheckStep, checkUsable } from './CheckStep.tsx';
import { DataStep } from './DataStep.tsx';
import { MethodStep, methodUsable, type MethodChoice } from './MethodStep.tsx';
import { ProgressStep } from './ProgressStep.tsx';
import { SourceStep, sourceUsable } from './SourceStep.tsx';

const STEPS = ['source', 'method', 'data', 'check', 'installing'] as const;
type Step = (typeof STEPS)[number];

interface InstallWizardProps {
  readonly defaultDataPath: string;
  readonly onInstalled: (record: InstallRecord) => void;
  readonly onClose: () => void;
}

/** The install wizard: one screen per step, the work done by the main process over IPC. */
export function InstallWizard({ defaultDataPath, onInstalled, onClose }: InstallWizardProps) {
  const { t } = useTranslation();
  const { message, report, clear } = useErrorMessage();
  const [step, setStep] = useState<Step>('source');
  const [source, setSource] = useState<GameFolderInspection | null>(null);
  const [sourceSize, setSourceSize] = useState<FolderSize | null>(null);
  const [choice, setChoice] = useState<MethodChoice>({ method: 'copy', target: null, steamConfirmed: false });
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
    return () => { current = false; };
  }, [source, report]);

  // The check runs every time the step is entered: the choices before it may have changed.
  useEffect(() => {
    if (step !== 'check' || !sourceUsable(source)) return;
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
    return () => { current = false; };
  }, [step, source, dataPath, report]);

  useEffect(() => ipcOn('event:install-progress', setProgress), []);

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
      .then(onInstalled)
      .catch((error: unknown) => {
        report(error);
        setStep('check');
      });
  };

  const cancel = (): void => {
    setCancelling(true);
    ipcInvoke('install:cancel').catch(report);
  };

  const canGoOn = (() => {
    switch (step) {
      case 'source': return sourceUsable(source);
      case 'method': return sourceUsable(source) && methodUsable(source, sourceSize, choice);
      case 'data': return dataPath.length > 0;
      case 'check': return checkUsable(check, missingAccepted);
      case 'installing': return false;
    }
  })();
  const index = STEPS.indexOf(step);
  const back = (): void => {
    clear();
    if (index === 0) onClose();
    else setStep(STEPS[index - 1]!);
  };
  const next = (): void => {
    clear();
    if (step === 'check') install();
    else setStep(STEPS[index + 1]!);
  };

  return (
    <div className="wizard">
      <ol className="wizard-steps">
        {STEPS.map((name, position) => (
          <li key={name} className={position === index ? 'current' : position < index ? 'done' : ''}>{t(`wizard.steps.${name}`)}</li>
        ))}
      </ol>
      <div className="wizard-body">
        {step === 'source' && <SourceStep source={source} onSource={(found) => { setSource(found); setChoice({ method: 'copy', target: null, steamConfirmed: false }); }} onError={report} />}
        {step === 'method' && sourceUsable(source) && <MethodStep source={source} sourceSize={sourceSize} choice={choice} onChoice={setChoice} onError={report} />}
        {step === 'data' && <DataStep dataPath={dataPath} onDataPath={setDataPath} onError={report} />}
        {step === 'check' && <CheckStep check={check} missingAccepted={missingAccepted} onMissingAccepted={setMissingAccepted} />}
        {step === 'installing' && <ProgressStep progress={progress} cancelling={cancelling} onCancel={cancel} />}
        {message && <p className="error-text">{message}</p>}
      </div>
      {step !== 'installing' && (
        <div className="wizard-actions">
          <button type="button" className="button" onClick={back}>{index === 0 ? t('wizard.cancel') : t('wizard.back')}</button>
          <button type="button" className="button button-primary" onClick={next} disabled={!canGoOn}>
            {step === 'check' ? t('wizard.install') : t('wizard.next')}
          </button>
        </div>
      )}
    </div>
  );
}
