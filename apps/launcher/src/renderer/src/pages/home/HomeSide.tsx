import { useTranslation } from 'react-i18next';
import type { InstallRecord } from '@shared/schemas/install.ts';
import type { Destination } from '../../shell/navigation.ts';
import { adaptationFor, isVerified } from '../../versions.ts';
import { missingFeatures } from '../copies/missing-features.ts';

interface HomeSideProps {
  readonly record: InstallRecord | null;
  readonly supportedVersions: readonly string[];
  readonly onNavigate: (to: Destination) => void;
}

/** The side panel of the home and about pages: requirements before installation, the current copy after. */
export function HomeSide({ record, supportedVersions, onNavigate }: HomeSideProps) {
  const { t } = useTranslation();
  if (!record) {
    return (
      <>
        <h3 className="side-heading">{t('side.requirements')}</h3>
        <div className="side-block">
          <dl className="kv">
            <dt>{t('side.game')}</dt>
            <dd>{t('side.gameValue')}</dd>
            <dt>{t('side.versions')}</dt>
            <dd>{supportedVersions.join(', ')}</dd>
            <dt>{t('side.space')}</dt>
            <dd>{t('side.spaceValue')}</dd>
          </dl>
        </div>
        <h3 className="side-heading">{t('side.about')}</h3>
        <div className="side-block side-text">
          {t('side.aboutBody')}
          <div><button type="button" className="more" onClick={() => onNavigate({ page: 'about' })}>{t('side.statement')} ›</button></div>
        </div>
        <div className="side-foot">{t('side.disclaimer')}</div>
      </>
    );
  }
  const missing = missingFeatures(record).length;
  const adaptation = adaptationFor(record.gameVersion, supportedVersions);
  return (
    <>
      <h3 className="side-heading">{t('side.currentCopy')}</h3>
      <div className="copy-card">
        <div className="copy-card-name">{t('side.copyName')}</div>
        <div className="copy-card-meta" title={record.copyPath}>{record.gameVersion ?? t('source.versionUnknown')} · {record.copyPath}</div>
      </div>
      <div className="side-block">
        <dl className="kv">
          <dt>{t('side.adaptation')}</dt>
          <dd>
            {adaptation ?? t('source.versionUnknown')}{' '}
            {isVerified(record.gameVersion, supportedVersions)
              ? <span className="ok">{t('adaptation.verified')}</span>
              : <span className="warn">{t('adaptation.nearest')}</span>}
          </dd>
          <dt>{t('side.features')}</dt>
          <dd>
            {missing === 0 ? (
              <span className="ok">{t('side.allAvailable')}</span>
            ) : (
              <>
                <span className="warn">{t('side.someMissing', { count: missing })}</span>{' '}
                <button type="button" className="link" onClick={() => onNavigate({ page: 'copies', section: 'features' })}>{t('side.details')}</button>
              </>
            )}
          </dd>
        </dl>
      </div>
      <div className="side-foot">{t('side.disclaimer')}</div>
    </>
  );
}
