import type { TFunction } from 'i18next';
import type { BarModel } from '../../shell/bar-model.ts';
import { formatBytes } from '../../format.ts';
import { WIZARD_STEPS, type InstallWizard } from './useInstallWizard.ts';

/** The bottom bar while the wizard runs: back on the left, next / install as the primary action. */
export function wizardBar(wizard: InstallWizard, t: TFunction): BarModel {
  const { step, index, check, progress, cancelling } = wizard;
  const stepOf = t('wizard.stepOf', { index: index + 1, total: WIZARD_STEPS.length });

  if (step === 'installing') {
    const phase = progress?.phase ?? 'checking';
    const tracking = (phase === 'copying' || phase === 'verifying') && progress !== null;
    const cancellable = tracking || phase === 'importing-decals';
    return {
      tone: 'busy',
      title: t(`progress.phase.${phase}`),
      detail: cancellable ? t('progress.cancelHint') : stepOf,
      progress: tracking
        ? {
          value: progress.doneBytes,
          max: progress.totalBytes,
          start: `${Math.floor((progress.doneBytes / Math.max(1, progress.totalBytes)) * 100)}%`,
          end: `${formatBytes(progress.doneBytes)} / ${formatBytes(progress.totalBytes)}`,
        }
        : { value: 0, max: null },
      primary: { label: t('wizard.installing'), disabled: true },
      ...(cancellable ? { secondary: { label: cancelling ? t('progress.cancelling') : t('progress.cancel'), disabled: cancelling, onClick: wizard.cancel } } : {}),
    };
  }

  const back = { label: index === 0 ? t('wizard.cancel') : t('wizard.back'), onClick: wizard.back };
  if (step === 'check' && check === null) {
    return {
      tone: 'busy',
      title: t('wizard.checking'),
      detail: t('wizard.checkingDetail'),
      progress: { value: 0, max: null },
      primary: { label: t('wizard.install'), disabled: true },
      secondary: back,
    };
  }
  return {
    tone: 'idle',
    title: t('wizard.barTitle', { step: t(`wizard.steps.${step}`) }),
    detail: stepOf,
    primary: { label: step === 'check' ? t('wizard.install') : t('wizard.next'), disabled: !wizard.canGoOn, onClick: wizard.next },
    secondary: back,
  };
}
