import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { OfficialImportOptions, OfficialPreview, OnlineDataSource } from '@shared/schemas/saves.ts';
import { Row } from '../../components/Row.tsx';
import { ipcInvoke } from '../../ipc.ts';

const DEFAULTS: OfficialImportOptions = {
  importSettings: true, unlockVehicles: true, includeUsedVehicles: false, equipment: 'full',
};

interface Props {
  readonly copyId: string;
  readonly userId: string;
  readonly readOnly: boolean;
  readonly onError: (error: unknown) => void;
  readonly onImported?: () => void;
}

export function OfficialSaveImport({ copyId, userId, readOnly, onError, onImported }: Props) {
  const { t, i18n } = useTranslation();
  const [sources, setSources] = useState<OnlineDataSource[] | null>(null);
  const [selectedAccount, setSelectedAccount] = useState<string>('');
  const [paths, setPaths] = useState<string[]>([]);
  const [options, setOptions] = useState(DEFAULTS);
  const [preview, setPreview] = useState<OfficialPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [imported, setImported] = useState(false);

  const stageAndPreview = async (accountId: string, includeUsed: boolean): Promise<string[]> => {
    const copied = await ipcInvoke('saves:copyOnlineData', { copyId, userId, accountId });
    setSelectedAccount(accountId);
    setPaths(copied);
    setImported(false);
    const nextPreview = await ipcInvoke('saves:previewOfficial', { copyId, userId, paths: copied, includeUsedVehicles: includeUsed });
    setPreview(nextPreview);
    return copied;
  };

  const discover = (importImmediately: boolean): void => {
    setBusy(true);
    setImported(false);
    ipcInvoke('saves:discoverOnlineData')
      .then(async (found) => {
        setSources(found);
        if (found.length === 0) {
          setSelectedAccount('');
          setPaths([]);
          setPreview(null);
          return;
        }
        const first = found[0]!;
        const copied = await stageAndPreview(first.accountId, options.includeUsedVehicles);
        if (importImmediately && found.length === 1 && !readOnly && (options.importSettings || options.unlockVehicles)) {
          const result = await ipcInvoke('saves:importOfficial', { copyId, userId, paths: copied, options });
          setPreview(result);
          setImported(true);
          onImported?.();
        }
      })
      .catch(onError)
      .finally(() => setBusy(false));
  };

  const selectOnlineAccount = (accountId: string): void => {
    if (!accountId) return;
    setBusy(true);
    setImported(false);
    stageAndPreview(accountId, options.includeUsedVehicles)
      .catch(onError)
      .finally(() => setBusy(false));
  };

  const choose = (): void => {
    ipcInvoke('saves:pickOfficialBackups').then((selection) => {
      if (selection.length === 0) return;
      setSelectedAccount('');
      setPaths(selection);
      setPreview(null);
      setImported(false);
    }).catch(onError);
  };

  const load = (targetPaths = paths, includeUsed = options.includeUsedVehicles): void => {
    if (targetPaths.length === 0) return;
    setBusy(true);
    setImported(false);
    ipcInvoke('saves:previewOfficial', { copyId, userId, paths: targetPaths, includeUsedVehicles: includeUsed })
      .then(setPreview)
      .catch(onError)
      .finally(() => setBusy(false));
  };

  const apply = (): void => {
    if (paths.length === 0) return;
    setBusy(true);
    ipcInvoke('saves:importOfficial', { copyId, userId, paths, options })
      .then((value) => {
        setPreview(value);
        setImported(true);
        onImported?.();
      })
      .catch(onError)
      .finally(() => setBusy(false));
  };

  const formatTime = (iso: string): string => {
    const parsed = Date.parse(iso);
    return Number.isNaN(parsed) ? iso : new Date(parsed).toLocaleString(i18n.language);
  };

  const canImportSelection = options.importSettings || options.unlockVehicles;

  return (
    <>
      <Row label={t('saves.official.auto')} hint={t('saves.official.autoHint')}>
        <button type="button" className="button button-primary" onClick={() => discover(true)} disabled={busy || readOnly || !canImportSelection}>
          {t('saves.official.oneClick')}
        </button>
        <button type="button" className="button" onClick={() => discover(false)} disabled={busy}>
          {t('saves.official.discover')}
        </button>
      </Row>
      {sources !== null && sources.length === 0 && (
        <p className="small">{t('saves.official.notFound')}</p>
      )}
      {sources !== null && sources.length > 0 && (
        <Row label={t('saves.official.account')} hint={sources.length > 1 ? t('saves.official.multipleAccounts', { count: sources.length }) : undefined}>
          <select
            className="select"
            aria-label={t('saves.official.account')}
            value={selectedAccount}
            disabled={busy}
            onChange={(event) => selectOnlineAccount(event.target.value)}
          >
            {sources.map((entry) => (
              <option key={entry.accountId} value={entry.accountId}>
                {t('saves.official.accountOption', {
                  id: entry.accountId,
                  files: entry.files.join(', '),
                  time: formatTime(entry.updatedAt),
                })}
              </option>
            ))}
          </select>
        </Row>
      )}
      <Row label={t('saves.official.files')} hint={t('saves.official.fileHint')}>
        <button type="button" className="button" onClick={choose} disabled={busy}>{t('saves.official.choose')}</button>
        {paths.length > 0 && (
          <span className="folder-path" data-ellipsis-tip={paths.join('\n')}>
            {paths.map((path) => path.split(/[\\/]/).at(-1)).join(', ')}
          </span>
        )}
      </Row>
      <Row label={t('saves.official.content')}>
        <label className="check check-inline">
          <input type="checkbox" checked={options.importSettings} disabled={busy} onChange={(event) => {
            setOptions({ ...options, importSettings: event.target.checked });
            setImported(false);
          }} />
          {t('saves.official.settings')}
        </label>
        <label className="check check-inline">
          <input type="checkbox" checked={options.unlockVehicles} disabled={busy} onChange={(event) => {
            setOptions({ ...options, unlockVehicles: event.target.checked });
            setImported(false);
          }} />
          {t('saves.official.unlock')}
        </label>
      </Row>
      <Row label={t('saves.official.equipment')} hint={t('saves.official.equipmentHint')}>
        <select className="select" aria-label={t('saves.official.equipment')} value={options.equipment} disabled={busy || !options.unlockVehicles}
          onChange={(event) => {
            setOptions({ ...options, equipment: event.target.value as OfficialImportOptions['equipment'] });
            setImported(false);
          }}>
          <option value="full">{t('saves.official.full')}</option>
          <option value="basic">{t('saves.official.basic')}</option>
          <option value="stock">{t('saves.official.stock')}</option>
        </select>
        <label className="check check-inline">
          <input type="checkbox" checked={options.includeUsedVehicles} disabled={busy || !options.unlockVehicles} onChange={(event) => {
            const nextInclude = event.target.checked;
            setOptions({ ...options, includeUsedVehicles: nextInclude });
            setImported(false);
            if (paths.length > 0 && preview) {
              load(paths, nextInclude);
            } else {
              setPreview(null);
            }
          }} />
          {t('saves.official.includeUsed')}
        </label>
      </Row>
      <div className="copy-list-actions">
        <button type="button" className="button" disabled={busy || paths.length === 0} onClick={() => load()}>{t('saves.official.preview')}</button>
        <button type="button" className="button button-primary"
          disabled={busy || readOnly || !preview || imported || !canImportSelection} onClick={apply}>
          {t('saves.official.import')}
        </button>
      </div>
      {readOnly && <p className="small">{t('saves.readOnly')}</p>}
      {preview && (
        <div className="maintenance-confirm">
          <p>{t('saves.official.summary', { files: preview.files.length, presets: preview.presets.length, vehicles: preview.vehicles.length })}</p>
          {preview.presets.map((preset, index) => <p key={index}>{preset.title} · {preset.vehicles.join(', ')}</p>)}
          {preview.omitted.length > 0 && <p>{t('saves.official.omitted', { names: preview.omitted.join(', ') })}</p>}
        </div>
      )}
      {imported && <p className="small" role="status">{t('saves.official.done')}</p>}
    </>
  );
}
