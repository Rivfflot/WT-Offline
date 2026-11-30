import { useTranslation } from 'react-i18next';
import type { FolderSize, GameFolderInspection } from '@shared/schemas/install.ts';
import { FolderField } from '../../components/FolderField.tsx';
import { Notice } from '../../components/Notice.tsx';
import { formatBytes } from '../../format.ts';
import { ipcInvoke } from '../../ipc.ts';
import { isVerified } from '../../versions.ts';

import type { WizardMode } from './useInstallWizard.ts';

interface SourceStepProps {
  readonly mode: WizardMode;
  readonly source: GameFolderInspection | null;
  readonly stockSource: GameFolderInspection | null;
  /** Null while the folder is measured. */
  readonly sourceSize: FolderSize | null;
  readonly supportedVersions: readonly string[];
  readonly onSource: (source: GameFolderInspection | null) => void;
  readonly onStockSource: (source: GameFolderInspection | null) => void;
  readonly onError: (error: unknown) => void;
}

/** Step 1: the player's War Thunder installation, its version and the adaptation used for it. */
export function SourceStep({ mode, source, stockSource, sourceSize, supportedVersions, onSource, onStockSource, onError }: SourceStepProps) {
  const { t } = useTranslation();
  const inspect = (path: string): void => {
    onSource(null);
    ipcInvoke('install:inspectGameFolder', { path }).then(onSource).catch(onError);
  };
  const inspectStock = (path: string): void => {
    onStockSource(null);
    ipcInvoke('install:inspectGameFolder', { path }).then(onStockSource).catch(onError);
  };
  return (
    <>
      <p className="lead">{t(mode === 'existing' ? 'source.existingBody' : 'source.body')}</p>
      <FolderField
        path={source?.path ?? null}
        dialogTitle={t(mode === 'existing' ? 'source.existingDialogTitle' : 'source.dialogTitle')}
        onChosen={inspect}
        onError={onError}
      />
      {source && <SourceVerdict source={source} sourceSize={sourceSize} supportedVersions={supportedVersions} />}
      {source?.needsStockSource && (
        <div className="maintenance-confirm">
          <p className="lead">{t('source.patchedNeedsStock')}</p>
          <FolderField
            path={stockSource?.path ?? null}
            dialogTitle={t('source.stockSourceTitle')}
            onChosen={inspectStock}
            onError={onError}
          />
          {stockSource && <StockSourceVerdict source={source} stockSource={stockSource} />}
        </div>
      )}
    </>
  );
}

function SourceVerdict({ source, sourceSize, supportedVersions }: { readonly source: GameFolderInspection; readonly sourceSize: FolderSize | null; readonly supportedVersions: readonly string[] }) {
  const { t } = useTranslation();
  if (source.missingFiles.length) {
    return <Notice tone="error">{t('source.notAGame', { files: source.missingFiles.join(', ') })}</Notice>;
  }
  const size = sourceSize ? t('source.size', { size: formatBytes(sourceSize.bytes), files: sourceSize.files.toLocaleString() }) : t('source.measuring');
  const backupNote = source.hasOfflineBackup ? <p className="small">{t('source.offlineBackupDetected')}</p> : null;
  if (isVerified(source.version, supportedVersions)) {
    return (
      <Notice tone="info">
        <p>{t('source.versionVerified', { version: source.version })}</p>
        <p className="small">{size}</p>
        {backupNote}
      </Notice>
    );
  }
  return (
    <Notice tone="warning">
      <p>
        {t('source.versionUnverified', { version: source.version ?? t('source.versionUnknown') })}
      </p>
      <p className="small">{size}</p>
      {backupNote}
    </Notice>
  );
}

function StockSourceVerdict({ source, stockSource }: { readonly source: GameFolderInspection; readonly stockSource: GameFolderInspection }) {
  const { t } = useTranslation();
  if (stockSource.missingFiles.length) {
    return <Notice tone="error">{t('source.notAGame', { files: stockSource.missingFiles.join(', ') })}</Notice>;
  }
  if (stockSource.needsStockSource) {
    return <Notice tone="error">{t('source.stockSourcePatched')}</Notice>;
  }
  if (source.version !== null && stockSource.version !== null && source.version !== stockSource.version) {
    return <Notice tone="error">{t('source.stockSourceVersionMismatch', { expected: source.version, actual: stockSource.version })}</Notice>;
  }
  return <Notice tone="info">{t('source.stockSourceReady', { version: stockSource.version ?? t('source.versionUnknown') })}</Notice>;
}

/** Whether the wizard may go past step 1. */
export function sourceUsable(
  source: GameFolderInspection | null,
  stockSource: GameFolderInspection | null = null,
): source is GameFolderInspection {
  if (source === null || source.missingFiles.length > 0) return false;
  if (!source.needsStockSource) return true;
  if (stockSource === null || stockSource.missingFiles.length > 0 || stockSource.needsStockSource) return false;
  return source.version === null || stockSource.version === null || source.version === stockSource.version;
}
