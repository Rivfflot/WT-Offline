import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { InstallRecord } from '@shared/schemas/install.ts';
import type { MaintenanceInfo, MaintenanceProgress, MaintenanceRequest } from '@shared/schemas/maintenance.ts';
import { ProgressBar } from '../../components/ProgressBar.tsx';
import { Row } from '../../components/Row.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { formatBytes } from '../../format.ts';
import { AppIpcError, ipcInvoke, ipcOn } from '../../ipc.ts';

interface CopyMaintenanceProps {
  readonly record: InstallRecord;
  readonly onError: (error: unknown) => void;
}

type Operation = MaintenanceRequest['operation'];

export function CopyMaintenance({ record, onError }: CopyMaintenanceProps) {
  const { t, i18n } = useTranslation();
  const [info, setInfo] = useState<MaintenanceInfo | null>(null);
  const [working, setWorking] = useState<Operation | null>(null);
  const [progress, setProgress] = useState<MaintenanceProgress | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleteData, setDeleteData] = useState(false);
  const [result, setResult] = useState<Operation | 'cancelled' | null>(null);

  useEffect(() => {
    let mounted = true;
    ipcInvoke('copies:maintenanceInfo', { id: record.id }).then((value) => {
      if (mounted) setInfo(value);
    }).catch(onError);
    return () => { mounted = false; };
  }, [record.id, record.gameVersion, onError]);

  useEffect(() => ipcOn('event:copy-maintenance', (event) => {
    if (event.id === record.id) setProgress(event);
  }), [record.id]);

  const run = (operation: Operation): void => {
    setResult(null);
    setWorking(operation);
    setProgress(null);
    ipcInvoke('copies:maintain', { id: record.id, operation, deleteData: operation === 'delete' && deleteData })
      .then(() => {
        setResult(operation);
        setConfirming(false);
      })
      .catch((error: unknown) => {
        if (error instanceof AppIpcError && error.code === 'maintenance_cancelled') setResult('cancelled');
        else onError(error);
      })
      .finally(() => setWorking(null));
  };

  return (
    <Sheet title={t('copies.sections.maintain')} aside={record.name}>
      <Row label={t('copies.maintenance.update')} hint={info?.sourceVersion
        ? t(info.updateAvailable
          ? (record.hardlinkedFiles?.length ? 'copies.maintenance.updateDetaches' : 'copies.maintenance.newVersion')
          : 'copies.maintenance.currentVersion', { version: info.sourceVersion })
        : t('copies.maintenance.noSource')}>
        <button type="button" className={info?.updateAvailable ? 'button button-primary' : 'button'}
          disabled={working !== null || !info?.updateAvailable} onClick={() => run('update')}>
          {t('copies.maintenance.updateAction')}
        </button>
      </Row>
      <Row label={t('copies.maintenance.spaceSaving')} hint={info?.spaceSavingAvailable
        ? t('copies.maintenance.spaceSavingHint') : t('copies.maintenance.spaceSavingUnavailable')}>
        <button type="button" className="button" disabled={working !== null || !info?.spaceSavingAvailable}
          onClick={() => run('compact')}>{t('copies.maintenance.compactAction')}</button>
      </Row>
      <Row label={t('copies.maintenance.check')} hint={record.lastCheckedAt
        ? t('copies.maintenance.lastCheck', { date: new Date(record.lastCheckedAt).toLocaleString(i18n.language) })
        : t('copies.maintenance.checkHint')}>
        <button type="button" className="button" disabled={working !== null} onClick={() => run('check')}>
          {t('copies.maintenance.check')}
        </button>
      </Row>
      <Row label={t('copies.maintenance.repair')} hint={t('copies.maintenance.repairHint')}>
        <button type="button" className="button" disabled={working !== null} onClick={() => run('repair')}>
          {t('copies.maintenance.repairAction')}
        </button>
      </Row>
      <Row label={t('copies.maintenance.delete')} hint={t('copies.maintenance.deleteHint')}>
        <button type="button" className="button" disabled={working !== null} onClick={() => {
          setConfirming(true);
          setDeleteData(false);
        }}>{t('copies.maintenance.deleteAction')}</button>
      </Row>
      {confirming && (
        <section className="maintenance-confirm" role="group" aria-label={t('copies.maintenance.confirm')}>
          <p>{t('copies.maintenance.deleteLocation', { path: record.copyPath })}</p>
          <label className="check">
            <input type="checkbox" checked={deleteData} disabled={working !== null} onChange={(event) => setDeleteData(event.target.checked)} />
            {t('copies.maintenance.deleteData', { path: record.dataPath })}
          </label>
          <div className="copy-list-actions">
            <button type="button" className="button" disabled={working !== null} onClick={() => setConfirming(false)}>{t('wizard.cancel')}</button>
            <button type="button" className="button button-primary" disabled={working !== null} onClick={() => run('delete')}>
              {t('copies.maintenance.confirm')}
            </button>
          </div>
        </section>
      )}
      {working && (
        <div className="maintenance-progress" role="status">
          <p>{t(`copies.maintenance.phase.${progress?.phase ?? 'checking'}`)}</p>
          <ProgressBar value={progress?.doneBytes ?? 0} max={progress?.totalBytes || null} />
          {progress?.totalBytes ? <p className="small">{formatBytes(progress.doneBytes)} / {formatBytes(progress.totalBytes)}</p> : null}
          {(working === 'update' || working === 'compact') && progress?.phase !== 'applying' && (
            <button type="button" className="button" onClick={() => ipcInvoke('copies:cancelMaintenance').catch(onError)}>
              {t('wizard.cancel')}
            </button>
          )}
        </div>
      )}
      {result && <p className="small" role="status">{t(`copies.maintenance.result.${result}`)}</p>}
    </Sheet>
  );
}
