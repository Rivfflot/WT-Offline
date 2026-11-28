import { useTranslation } from 'react-i18next';
import type { InstallRecord } from '@shared/schemas/install.ts';
import { Row } from '../../components/Row.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ipcInvoke } from '../../ipc.ts';
import { adaptationFor, isVerified } from '../../versions.ts';
import { missingFeatures } from './missing-features.ts';

interface CopySummaryProps {
  readonly record: InstallRecord;
  readonly supportedVersions: readonly string[];
  readonly onShowFeatures: () => void;
  readonly onReinstall: () => void;
  readonly onError: (error: unknown) => void;
}

/** What is installed where: version, adaptation, folders, installation type. */
export function CopySummary({ record, supportedVersions, onShowFeatures, onReinstall, onError }: CopySummaryProps) {
  const { t, i18n } = useTranslation();
  const missing = missingFeatures(record).length;
  const verified = isVerified(record.gameVersion, supportedVersions);
  const folder = (path: string) => (
    <>
      <span className="folder-path" title={path}>{path}</span>
      <button type="button" className="button" onClick={() => ipcInvoke('app:openFolder', { path }).catch(onError)}>{t('copies.summary.open')}</button>
    </>
  );
  return (
    <Sheet
      title={t('copies.sections.summary')}
      foot={<button type="button" className="button" onClick={onReinstall}>{t('copies.reinstall')}</button>}
    >
      <Row label={t('copies.summary.version')}>{record.gameVersion ?? t('source.versionUnknown')}</Row>
      <Row label={t('copies.summary.adaptation')} hint={t('copies.summary.adaptationHint')}>
        {adaptationFor(record.gameVersion, supportedVersions) ?? t('source.versionUnknown')}
        <span className={verified ? 'ok' : 'warn'}>{verified ? t('adaptation.verified') : t('adaptation.nearest')}</span>
      </Row>
      <Row label={t('copies.summary.location')}>{folder(record.copyPath)}</Row>
      <Row label={t('copies.summary.method')}>{t(`copies.summary.methods.${record.method}`)}</Row>
      <Row label={t('copies.summary.stock')} hint={t('copies.summary.stockHint')}>{folder(record.stockBackupPath)}</Row>
      <Row label={t('copies.summary.data')} hint={t('copies.summary.dataHint')}>{folder(record.dataPath)}</Row>
      <Row label={t('copies.summary.installedAt')}>{new Date(record.installedAt).toLocaleString(i18n.language)}</Row>
      <Row label={t('copies.summary.features')}>
        {missing === 0 ? (
          <span className="ok">{t('side.allAvailable')}</span>
        ) : (
          <>
            <span className="warn">{t('side.someMissing', { count: missing })}</span>
            <button type="button" className="link" onClick={onShowFeatures}>{t('side.details')}</button>
          </>
        )}
      </Row>
    </Sheet>
  );
}
