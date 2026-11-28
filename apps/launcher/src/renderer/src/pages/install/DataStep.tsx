import { useTranslation } from 'react-i18next';
import { FolderField } from '../../components/FolderField.tsx';

interface DataStepProps {
  readonly dataPath: string;
  readonly onDataPath: (path: string) => void;
  readonly onError: (error: unknown) => void;
}

/** Step 3: where saves, caches and logs of the offline version are kept. */
export function DataStep({ dataPath, onDataPath, onError }: DataStepProps) {
  const { t } = useTranslation();
  return (
    <section className="step">
      <h2>{t('data.title')}</h2>
      <p className="muted">{t('data.body')}</p>
      <FolderField path={dataPath} dialogTitle={t('data.title')} onChosen={onDataPath} onError={onError} />
    </section>
  );
}
