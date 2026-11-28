import { useTranslation } from 'react-i18next';
import { WIZARD_STEPS, type WizardStep } from './useInstallWizard.ts';

/** The wizard's step list in the side panel. */
export function WizardSide({ step }: { readonly step: WizardStep }) {
  const { t } = useTranslation();
  const index = WIZARD_STEPS.indexOf(step);
  return (
    <>
      <h3 className="side-heading">{t('wizard.title')}</h3>
      <ol className="wizard-steps">
        {WIZARD_STEPS.map((name, position) => (
          <li key={name} className={position === index ? 'current' : position < index ? 'done' : undefined}>
            {t(`wizard.steps.${name}`)}
          </li>
        ))}
      </ol>
      <div className="side-foot">{t('wizard.note')}</div>
    </>
  );
}
