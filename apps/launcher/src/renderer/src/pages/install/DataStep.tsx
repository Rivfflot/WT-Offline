import { useTranslation } from 'react-i18next';
import { FolderField } from '../../components/FolderField.tsx';
import { Row } from '../../components/Row.tsx';

interface DataStepProps {
  readonly dataPath: string;
  readonly decalSource: string | null;
  readonly onDecalSource: (path: string | null) => void;
  readonly onDataPath: (path: string) => void;
  readonly onError: (error: unknown) => void;
}

/** Step 3: where saves, caches and logs of the offline version are kept. */
export function DataStep({ dataPath, decalSource, onDataPath, onDecalSource, onError }: DataStepProps) {
  const { t } = useTranslation();
  return (
    <>
      <p className="lead">{t('data.body')}</p>
      <FolderField path={dataPath} dialogTitle={t('data.dialogTitle')} onChosen={onDataPath} onError={onError} />
      <Row label={t('decals.source')} hint={t('decals.hint')}>
        <FolderField path={decalSource} dialogTitle={t('decals.choose')} onChosen={onDecalSource} onError={onError} />
        {decalSource && <button type="button" className="button" onClick={() => onDecalSource(null)}>{t('decals.useDefault')}</button>}
      </Row>
    </>
  );
}
