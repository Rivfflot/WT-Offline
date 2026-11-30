import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { InstallRecord } from '@shared/schemas/install.ts';
import { Row } from '../../components/Row.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ipcInvoke } from '../../ipc.ts';
import { isVerified } from '../../versions.ts';
import { missingFeatures } from './missing-features.ts';

interface CopySummaryProps {
  readonly record: InstallRecord;
  readonly supportedVersions: readonly string[];
  readonly onShowFeatures: () => void;
  readonly onRelocate: () => void;
  readonly onError: (error: unknown) => void;
}

/** What is installed where: version, adaptation, folders, installation type. */
export function CopySummary({ record, supportedVersions, onShowFeatures, onRelocate, onError }: CopySummaryProps) {
  const { t, i18n } = useTranslation();
  const [name, setName] = useState(record.name);
  const [importing, setImporting] = useState(false);
  useEffect(() => setName(record.name), [record.id, record.name]);
  const missing = missingFeatures(record).length;
  const verified = isVerified(record.gameVersion, supportedVersions);
  const applyDecals = async (chooseFolder: boolean): Promise<void> => {
    setImporting(true);
    try {
      const path = chooseFolder ? (await ipcInvoke('dialog:pickFolder', { title: t('decals.choose') })).path : null;
      if (chooseFolder && path === null) return;
      await ipcInvoke('copies:setDecalSource', { id: record.id, path });
    } catch (error) {
      onError(error);
    } finally {
      setImporting(false);
    }
  };
  const folder = (path: string) => (
    <>
      <span className="folder-path" data-ellipsis-tip={path}>{path}</span>
      <button type="button" className="button" onClick={() => ipcInvoke('app:openFolder', { path }).catch(onError)}>{t('copies.summary.open')}</button>
    </>
  );
  return (
    <Sheet title={t('copies.sections.summary')} aside={record.name}>
      <Row label={t('copies.summary.name')}>
        <input className="input" aria-label={t('copies.summary.name')} value={name} onChange={(event) => setName(event.target.value)} />
        <button type="button" className="button" disabled={name.trim().length === 0 || name.trim() === record.name} onClick={() => {
          ipcInvoke('copies:rename', { id: record.id, name }).catch(onError);
        }}>{t('copies.summary.rename')}</button>
      </Row>
      <Row label={t('copies.summary.version')}>{record.gameVersion ?? t('source.versionUnknown')}</Row>
      <Row label={t('copies.summary.adaptation')} hint={t('copies.summary.adaptationHint')}>
        <span className={verified ? 'ok' : 'warn'}>{verified ? t('adaptation.verified') : t('adaptation.unverified')}</span>
      </Row>
      <Row label={t('copies.summary.location')} hint={record.folderMissing ? t('copies.summary.missingHint') : undefined}>
        <span className="folder-path" data-ellipsis-tip={record.copyPath}>{record.copyPath}</span>
        {record.folderMissing && <span className="warn">{t('copies.missingFolder')}</span>}
        <button type="button" className={record.folderMissing ? 'button button-primary' : 'button'} onClick={onRelocate}>
          {t('copies.relocate')}
        </button>
        {!record.folderMissing && (
          <button type="button" className="button" onClick={() => ipcInvoke('app:openFolder', { path: record.copyPath }).catch(onError)}>
            {t('copies.summary.open')}
          </button>
        )}
      </Row>
      <Row label={t('copies.summary.method')}>{t(`copies.summary.methods.${record.hardlinkedFiles?.length ? 'hardlink' : record.method}`)}</Row>
      {record.sourcePath && <Row label={t('copies.summary.source')}>{folder(record.sourcePath)}</Row>}
      <Row label={t('copies.summary.stock')} hint={t('copies.summary.stockHint')}>{folder(record.stockBackupPath)}</Row>
      <Row label={t('copies.summary.data')} hint={t('copies.summary.dataHint')}>{folder(record.dataPath)}</Row>
      <Row label={t('decals.source')} hint={t('decals.hint')}>
        <span>{t(importing ? 'decals.importing' : record.decalCacheId ? 'decals.imported' : 'decals.default')}</span>
        <button type="button" className="button" disabled={importing} onClick={() => { void applyDecals(true); }}>
          {t('decals.choose')}
        </button>
        {record.decalCacheId && (
          <button type="button" className="button" disabled={importing} onClick={() => { void applyDecals(false); }}>
            {t('decals.useDefault')}
          </button>
        )}
      </Row>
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
