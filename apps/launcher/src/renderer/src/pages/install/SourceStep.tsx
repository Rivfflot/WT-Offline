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
  /** Null while the folder is measured. */
  readonly sourceSize: FolderSize | null;
  readonly supportedVersions: readonly string[];
  readonly onSource: (source: GameFolderInspection | null) => void;
  readonly onError: (error: unknown) => void;
}

/** Step 1: the player's War Thunder installation, its version and the adaptation used for it. */
export function SourceStep({ mode, source, sourceSize, supportedVersions, onSource, onError }: SourceStepProps) {
  const { t } = useTranslation();
  const inspect = (path: string): void => {
    onSource(null);
    ipcInvoke('install:inspectGameFolder', { path }).then(onSource).catch(onError);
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

/** Whether the wizard may go past step 1. */
export function sourceUsable(source: GameFolderInspection | null): source is GameFolderInspection {
  return source !== null && source.missingFiles.length === 0;
}
