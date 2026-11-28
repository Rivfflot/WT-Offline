import { useTranslation } from 'react-i18next';
import type { InstallRecord } from '@shared/schemas/install.ts';
import { featureName } from '../features.ts';

/** What is installed where, and which features are missing. */
export function InstallSummary({ record }: { readonly record: InstallRecord }) {
  const { t } = useTranslation();
  const missing = [...new Set(record.unavailablePatches.flatMap((patch) => patch.features))];
  return (
    <>
      <dl className="summary">
        <dt>{t('summary.copy')}</dt>
        <dd>{record.copyPath}</dd>
        <dt>{t('summary.data')}</dt>
        <dd>{record.dataPath}</dd>
        <dt>{t('summary.version')}</dt>
        <dd>{record.gameVersion ?? t('source.versionUnknown')}</dd>
        <dt>{t('summary.method')}</dt>
        <dd>{t(`summary.methods.${record.method}`)}</dd>
      </dl>
      {missing.length > 0 && (
        <div className="muted">
          <p>{t('summary.missing')}</p>
          <ul>
            {missing.map((feature) => <li key={feature}>{featureName(t, feature)}</li>)}
          </ul>
        </div>
      )}
    </>
  );
}
