import { useTranslation } from 'react-i18next';
import type { GameFolderInspection } from '@shared/schemas/install.ts';
import { FolderField } from '../../components/FolderField.tsx';
import { Notice } from '../../components/Notice.tsx';
import { ipcInvoke } from '../../ipc.ts';

interface SourceStepProps {
  readonly source: GameFolderInspection | null;
  readonly onSource: (source: GameFolderInspection | null) => void;
  readonly onError: (error: unknown) => void;
}

/** Step 1: the player's War Thunder installation. */
export function SourceStep({ source, onSource, onError }: SourceStepProps) {
  const { t } = useTranslation();
  const inspect = (path: string): void => {
    onSource(null);
    ipcInvoke('install:inspectGameFolder', { path }).then(onSource).catch(onError);
  };
  return (
    <section className="step">
      <h2>{t('source.title')}</h2>
      <p className="muted">{t('source.body')}</p>
      <FolderField path={source?.path ?? null} dialogTitle={t('source.title')} onChosen={inspect} onError={onError} />
      {source && <SourceVerdict source={source} />}
    </section>
  );
}

function SourceVerdict({ source }: { readonly source: GameFolderInspection }) {
  const { t } = useTranslation();
  if (source.missingFiles.length) {
    return <Notice tone="error">{t('source.notAGame', { files: source.missingFiles.join(', ') })}</Notice>;
  }
  const verified = source.version !== null && source.verifiedVersions.includes(source.version);
  return verified ? (
    <Notice tone="info">{t('source.versionVerified', { version: source.version })}</Notice>
  ) : (
    <Notice tone="warning">
      {t('source.versionUnverified', { version: source.version ?? t('source.versionUnknown'), verified: source.verifiedVersions.join(', ') })}
    </Notice>
  );
}

/** Whether the wizard may go past step 1. */
export function sourceUsable(source: GameFolderInspection | null): source is GameFolderInspection {
  return source !== null && source.missingFiles.length === 0;
}
