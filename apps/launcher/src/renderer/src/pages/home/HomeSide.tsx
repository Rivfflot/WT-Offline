import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { InstallRecord } from '@shared/schemas/install.ts';
import type { Destination } from '../../shell/navigation.ts';
import { isVerified } from '../../versions.ts';
import { missingFeatures } from '../copies/missing-features.ts';

interface HomeSideProps {
  readonly record: InstallRecord | null;
  readonly copies: readonly InstallRecord[];
  readonly onSelectCopy: (id: string) => void;
  readonly supportedVersions: readonly string[];
  readonly onNavigate: (to: Destination) => void;
}

/** The side panel of the home and about pages: requirements before installation, the current copy after. */
export function HomeSide({ record, copies, supportedVersions, onNavigate, onSelectCopy }: HomeSideProps) {
  const { t } = useTranslation();
  const [choosingCopy, setChoosingCopy] = useState(false);
  if (!record) {
    return (
      <>
        <h3 className="side-heading">{t('side.requirements')}</h3>
        <div className="side-block">
          <dl className="kv install-requirements">
            <dt>{t('side.game')}</dt>
            <dd>{t('side.gameValue')}</dd>
            <dt>{t('side.versions')}</dt>
            <dd>{supportedVersions.join(', ')}</dd>
            <dt>{t('side.space')}</dt>
            <dd>{t('side.spaceValue')}</dd>
          </dl>
        </div>
      </>
    );
  }
  const missing = missingFeatures(record).length;
  return (
    <>
      <h3 className="side-heading">{t('side.currentCopy')}</h3>
      <button type="button" className="copy-card copy-card-button" aria-expanded={choosingCopy} onClick={() => setChoosingCopy(!choosingCopy)}>
        <span className="copy-card-name">
          {record.name}
          {record.folderMissing && <> · <span className="warn">{t('copies.missingFolder')}</span></>}
        </span>
        <span className="copy-card-meta" data-ellipsis-tip={`${record.gameVersion ?? t('source.versionUnknown')} · ${record.copyPath}`}>
          {record.gameVersion ?? t('source.versionUnknown')} · {record.copyPath}
        </span>
      </button>
      {choosingCopy && (
        <div className="copy-picker">
          {copies.map((copy) => (
            <button key={copy.id} type="button" className="button" disabled={copy.id === record.id} onClick={() => {
              setChoosingCopy(false);
              onSelectCopy(copy.id);
            }}>
              {copy.name} · {copy.folderMissing ? t('copies.missingFolder') : (copy.gameVersion ?? t('source.versionUnknown'))}
            </button>
          ))}
        </div>
      )}
      <div className="side-block">
        <dl className="kv">
          <dt>{t('side.adaptation')}</dt>
          <dd>
            {isVerified(record.gameVersion, supportedVersions)
              ? <span className="ok">{t('adaptation.verified')}</span>
              : <span className="warn">{t('adaptation.unverified')}</span>}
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
    </>
  );
}
