import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SaveBackup, SaveDetails } from '@shared/schemas/saves.ts';
import { Row } from '../../components/Row.tsx';
import { formatBytes } from '../../format.ts';
import { ipcInvoke } from '../../ipc.ts';

interface Props {
  readonly copyId: string;
  readonly userId: string;
  readonly readOnly: boolean;
  readonly onError: (error: unknown) => void;
  readonly onRestored: (details: SaveDetails) => void;
}

export function SaveBackups({ copyId, userId, readOnly, onError, onRestored }: Props) {
  const { t, i18n } = useTranslation();
  const [backups, setBackups] = useState<SaveBackup[]>([]);
  const [automatic, setAutomatic] = useState(true);
  const [busy, setBusy] = useState(false);
  const [restore, setRestore] = useState<SaveBackup | null>(null);
  const keys = { copyId, userId };

  useEffect(() => {
    let mounted = true;
    Promise.all([ipcInvoke('saves:listBackups', { copyId, userId }), ipcInvoke('settings:get')]).then(([list, settings]) => {
      if (!mounted) return;
      setBackups(list);
      setAutomatic(settings.autoSaveBackups);
    }).catch(onError);
    return () => { mounted = false; };
  }, [copyId, userId, onError]);

  function take(): void {
    setBusy(true);
    ipcInvoke('saves:takeBackup', keys).then(setBackups).catch(onError).finally(() => setBusy(false));
  }

  function apply(name: string): void {
    setBusy(true);
    ipcInvoke('saves:restoreBackup', { ...keys, name }).then(async (details) => {
      onRestored(details);
      setRestore(null);
      setBackups(await ipcInvoke('saves:listBackups', keys));
    }).catch(onError).finally(() => setBusy(false));
  }

  return (
    <>
      <Row label={t('saves.archive.automatic')} hint={t('saves.archive.retention')}>
        <input type="checkbox" aria-label={t('saves.archive.automatic')} checked={automatic} onChange={(event) => {
          ipcInvoke('settings:update', { autoSaveBackups: event.target.checked })
            .then((settings) => setAutomatic(settings.autoSaveBackups)).catch(onError);
        }} />
      </Row>
      {readOnly && <p className="small">{t('saves.readOnly')}</p>}
      <button type="button" className="button" disabled={busy || readOnly} onClick={take}>{t('saves.archive.backup')}</button>
      {backups.length === 0 && <p className="lead">{t('saves.archive.noBackups')}</p>}
      {backups.map((backup) => (
        <Row key={backup.name} label={new Date(backup.createdAt).toLocaleString(i18n.language)} hint={t(`saves.archive.type.${backup.type}`)}>
          <span>{formatBytes(backup.size)}</span>
          <button type="button" className="button" disabled={busy || readOnly} onClick={() => setRestore(backup)}>{t('saves.archive.restore')}</button>
        </Row>
      ))}
      {restore && (
        <div className="maintenance-confirm">
          <p>{t('saves.archive.confirmRestore')}</p>
          <div className="copy-list-actions">
            <button type="button" className="button" disabled={busy} onClick={() => setRestore(null)}>{t('wizard.cancel')}</button>
            <button type="button" className="button button-primary" disabled={busy || readOnly} onClick={() => apply(restore.name)}>{t('saves.archive.restore')}</button>
          </div>
        </div>
      )}
    </>
  );
}
