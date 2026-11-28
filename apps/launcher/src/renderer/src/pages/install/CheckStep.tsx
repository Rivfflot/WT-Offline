import { useTranslation } from 'react-i18next';
import type { PatchCheck, UnavailablePatch } from '@shared/schemas/install.ts';
import { Notice } from '../../components/Notice.tsx';
import { ProgressBar } from '../../components/ProgressBar.tsx';
import { featureName } from '../../features.ts';

interface CheckStepProps {
  /** Null while the check runs. */
  readonly check: PatchCheck | null;
  readonly missingAccepted: boolean;
  readonly onMissingAccepted: (accepted: boolean) => void;
}

/** Step 4: which of the offline version's changes fit the player's game build. */
export function CheckStep({ check, missingAccepted, onMissingAccepted }: CheckStepProps) {
  const { t } = useTranslation();
  if (!check) {
    return (
      <section className="step">
        <h2>{t('check.title')}</h2>
        <p className="muted">{t('check.running')}</p>
        <ProgressBar value={0} max={null} />
      </section>
    );
  }
  const essential = check.unavailable.filter((patch) => patch.essential);
  return (
    <section className="step">
      <h2>{t('check.title')}</h2>
      {check.unavailable.length === 0 && <Notice tone="info">{t('check.allFit', { count: check.exePatchesReady + check.guiPatchesReady })}</Notice>}
      {essential.length > 0 && (
        <Notice tone="error">
          <p>{t('check.essentialMissing')}</p>
          <PatchList patches={essential} />
        </Notice>
      )}
      {essential.length === 0 && check.unavailable.length > 0 && (
        <Notice tone="warning">
          <p>{t('check.someMissing')}</p>
          <PatchList patches={check.unavailable} />
          <label className="check">
            <input type="checkbox" checked={missingAccepted} onChange={(event) => onMissingAccepted(event.target.checked)} />
            {t('check.accept')}
          </label>
        </Notice>
      )}
    </section>
  );
}

/** The features the unavailable patches cover, each once, with the patches behind them. */
function PatchList({ patches }: { readonly patches: readonly UnavailablePatch[] }) {
  const { t } = useTranslation();
  const features = [...new Set(patches.flatMap((patch) => patch.features))];
  return (
    <>
      <ul>
        {features.map((feature) => <li key={feature}>{featureName(t, feature)}</li>)}
      </ul>
      <details>
        <summary>{t('check.details')}</summary>
        <ul className="patch-details">
          {patches.map((patch) => <li key={patch.patchId}><code>{patch.patchId}</code>: {patch.reason}</li>)}
        </ul>
      </details>
    </>
  );
}

/** Whether the wizard may start the installation. */
export function checkUsable(check: PatchCheck | null, missingAccepted: boolean): boolean {
  if (!check || check.unavailable.some((patch) => patch.essential)) return false;
  return check.unavailable.length === 0 || missingAccepted;
}
