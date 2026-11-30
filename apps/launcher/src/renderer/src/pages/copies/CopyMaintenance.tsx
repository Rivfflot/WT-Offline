import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { IpcInput } from '@shared/ipc/contract.ts';
import type { InstallRecord } from '@shared/schemas/install.ts';
import type { MaintenanceInfo, MaintenanceProgress, MaintenanceRequest } from '@shared/schemas/maintenance.ts';
import { ProgressBar } from '../../components/ProgressBar.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { formatBytes } from '../../format.ts';
import { AppIpcError, ipcInvoke, ipcOn } from '../../ipc.ts';
import { CopyMaintenanceActions, CopyRemoval, type CopyRemovalOptions } from './CopyMaintenanceControls.tsx';

interface CopyMaintenanceProps {
  readonly record: InstallRecord;
  readonly onError: (error: unknown) => void;
}

type Operation = MaintenanceRequest['operation'];
type OperationOptions = Pick<IpcInput<'copies:maintain'>, 'deleteData' | 'steamLocations'>;

export function CopyMaintenance({ record, onError }: CopyMaintenanceProps) {
  const { t } = useTranslation();
  const [info, setInfo] = useState<MaintenanceInfo | null>(null);
  const [working, setWorking] = useState<Operation | null>(null);
  const [progress, setProgress] = useState<MaintenanceProgress | null>(null);
  const [removal, setRemoval] = useState<CopyRemovalOptions | null>(null);
  const [result, setResult] = useState<Operation | 'cancelled' | null>(null);

  useEffect(() => {
    let mounted = true;
    ipcInvoke('copies:maintenanceInfo', { id: record.id }).then((value) => {
      if (mounted) setInfo(value);
    }).catch(onError);
    return () => { mounted = false; };
  }, [record.id, record.gameVersion, record.steamLibraryConfirmation, onError]);

  useEffect(() => ipcOn('event:copy-maintenance', (event) => {
    if (event.id === record.id) setProgress(event);
  }), [record.id]);

  const run = (operation: Operation, options: OperationOptions = {}): void => {
    setResult(null);
    setWorking(operation);
    setProgress(null);
    ipcInvoke('copies:maintain', { id: record.id, operation, ...options })
      .then(() => {
        setResult(operation);
        setRemoval(null);
      })
      .catch((error: unknown) => {
        if (error instanceof AppIpcError && error.code === 'maintenance_cancelled') setResult('cancelled');
        else onError(error);
      })
      .finally(() => setWorking(null));
  };

  const busy = working !== null;
  return (
    <Sheet title={t('copies.sections.maintain')} aside={record.name}>
      <CopyMaintenanceActions
        record={record}
        info={info}
        busy={busy}
        onRun={run}
        onConfirmSteam={(steamLocations) => run('confirm-steam', { steamLocations })}
      />
      <CopyRemoval
        record={record}
        info={info}
        busy={busy}
        options={removal}
        onOptionsChange={setRemoval}
        onRemove={(deleteData) => run('delete', { deleteData })}
      />
      {working && (
        <MaintenanceStatus
          operation={working}
          progress={progress}
          onCancel={() => ipcInvoke('copies:cancelMaintenance').catch(onError)}
        />
      )}
      {result && <p className="small" role="status">{t(`copies.maintenance.result.${result}`)}</p>}
    </Sheet>
  );
}

interface MaintenanceStatusProps {
  readonly operation: Operation;
  readonly progress: MaintenanceProgress | null;
  readonly onCancel: () => void;
}

function MaintenanceStatus({ operation, progress, onCancel }: MaintenanceStatusProps) {
  const { t } = useTranslation();
  return (
    <div className="maintenance-progress" role="status">
      <p>{t(`copies.maintenance.phase.${progress?.phase ?? 'checking'}`)}</p>
      <ProgressBar value={progress?.doneBytes ?? 0} max={progress?.totalBytes || null} />
      {progress?.totalBytes ? <p className="small">{formatBytes(progress.doneBytes)} / {formatBytes(progress.totalBytes)}</p> : null}
      {(operation === 'update' || operation === 'compact') && progress?.phase !== 'applying' && (
        <button type="button" className="button" onClick={onCancel}>
          {t('wizard.cancel')}
        </button>
      )}
    </div>
  );
}
