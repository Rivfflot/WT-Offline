import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { OfficialImportOptions, OfficialPreview } from '@shared/schemas/saves.ts';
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
}

export function OfficialSaveImport({ copyId, userId, readOnly, onError }: Props) {
  const { t } = useTranslation();
  const [paths, setPaths] = useState<string[]>([]);
  const [options, setOptions] = useState(DEFAULTS);
  const [preview, setPreview] = useState<OfficialPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [imported, setImported] = useState(false);
  const request = { copyId, userId, paths };

  const choose = (): void => {
    ipcInvoke('saves:pickOfficialBackups').then((selection) => {
      if (selection.length === 0) return;
      setPaths(selection);
      setPreview(null);
      setImported(false);
    }).catch(onError);
  };

  const load = (): void => {
    setBusy(true);
    setImported(false);
    ipcInvoke('saves:previewOfficial', { ...request, includeUsedVehicles: options.includeUsedVehicles })
      .then(setPreview).catch(onError).finally(() => setBusy(false));
  };

  const apply = (): void => {
    setBusy(true);
    ipcInvoke('saves:importOfficial', { ...request, options }).then((value) => {
      setPreview(value);
      setImported(true);
    }).catch(onError).finally(() => setBusy(false));
  };

  return (
    <>
      <Row label={t('saves.official.files')} hint={t('saves.official.fileHint')}>
        <button type="button" className="button" onClick={choose} disabled={busy}>{t('saves.official.choose')}</button>
        {paths.length > 0 && <span className="folder-path" title={paths.join('\n')}>{paths.map((path) => path.split(/[\\/]/).at(-1)).join(', ')}</span>}
      </Row>
      <Row label={t('saves.official.content')}>
        <label className="check check-inline">
          <input type="checkbox" checked={options.importSettings} disabled={busy} onChange={(event) => {
            setOptions({ ...options, importSettings: event.target.checked });
          }} />
          {t('saves.official.settings')}
        </label>
        <label className="check check-inline">
          <input type="checkbox" checked={options.unlockVehicles} disabled={busy} onChange={(event) => {
            setOptions({ ...options, unlockVehicles: event.target.checked });
          }} />
          {t('saves.official.unlock')}
        </label>
      </Row>
      <Row label={t('saves.official.equipment')}>
        <select className="select" aria-label={t('saves.official.equipment')} value={options.equipment} disabled={busy || !options.unlockVehicles}
          onChange={(event) => setOptions({ ...options, equipment: event.target.value as OfficialImportOptions['equipment'] })}>
          <option value="full">{t('saves.official.full')}</option>
          <option value="basic">{t('saves.official.basic')}</option>
          <option value="stock">{t('saves.official.stock')}</option>
        </select>
        <label className="check check-inline">
          <input type="checkbox" checked={options.includeUsedVehicles} disabled={busy || !options.unlockVehicles} onChange={(event) => {
            setOptions({ ...options, includeUsedVehicles: event.target.checked });
            setPreview(null);
            setImported(false);
          }} />
          {t('saves.official.includeUsed')}
        </label>
      </Row>
      <div className="copy-list-actions">
        <button type="button" className="button" disabled={busy || paths.length === 0} onClick={load}>{t('saves.official.preview')}</button>
        <button type="button" className="button button-primary"
          disabled={busy || readOnly || !preview || imported || (!options.importSettings && !options.unlockVehicles)} onClick={apply}>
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
