import { useTranslation } from 'react-i18next';
import type { WizardMode } from './useInstallWizard.ts';

interface ModeStepProps {
  readonly mode: WizardMode;
  readonly onMode: (mode: WizardMode) => void;
}

/** Step 1: choose whether to install a new offline client or register an existing one. */
export function ModeStep({ mode, onMode }: ModeStepProps) {
  const { t } = useTranslation();
  const options: ReadonlyArray<{ readonly value: WizardMode; readonly title: string; readonly body: string }> = [
    { value: 'new', title: t('mode.newTitle'), body: t('mode.newBody') },
    { value: 'existing', title: t('mode.existingTitle'), body: t('mode.existingBody') },
  ];
  return (
    <>
      <p className="lead">{t('mode.body')}</p>
      {options.map((option) => {
        const selected = mode === option.value;
        return (
          <div
            key={option.value}
            className={selected ? 'choice choice-selected' : 'choice'}
            onClick={selected ? undefined : () => onMode(option.value)}
          >
            <input
              type="radio"
              name="wizard-mode"
              checked={selected}
              onChange={() => onMode(option.value)}
              aria-label={option.title}
            />
            <span className="choice-title">{option.title}</span>
            <div className="choice-body">{option.body}</div>
          </div>
        );
      })}
    </>
  );
}
