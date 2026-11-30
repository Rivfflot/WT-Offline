import { useTranslation } from 'react-i18next';
import type { Copies } from '@shared/schemas/install.ts';
import { Sheet } from '../../components/Sheet.tsx';
import { isVerified } from '../../versions.ts';

interface CopyListProps {
  readonly registry: Copies;
  readonly supportedVersions: readonly string[];
  readonly onSelect: (id: string, detail?: boolean) => void;
  readonly onRelocate: (id: string) => void;
  readonly onAdd: () => void;
  readonly onAddExisting: () => void;
}

export function CopyList({ registry, supportedVersions, onSelect, onRelocate, onAdd, onAddExisting }: CopyListProps) {
  const { t } = useTranslation();
  return (
    <Sheet title={t('copies.sections.list')}>
      {registry.copies.length === 0 && <p className="lead">{t('copies.none')}</p>}
      <div className="copy-list">
        {registry.copies.map((copy) => {
          const current = copy.id === registry.current;
          const unknown = t('source.versionUnknown');
          return (
            <article key={copy.id} className={current ? 'copy-list-card copy-list-current' : 'copy-list-card'}>
              <div className="copy-list-heading">
                <strong>{copy.name}</strong>
                {current && <span className="ok">{t('copies.list.current')}</span>}
                {copy.folderMissing && <span className="warn">{t('copies.missingFolder')}</span>}
              </div>
              <dl className="kv">
                <dt>{t('copies.summary.version')}</dt>
                <dd>{copy.gameVersion ?? unknown}</dd>
                <dt>{t('copies.summary.adaptation')}</dt>
                <dd>
                  {isVerified(copy.gameVersion, supportedVersions)
                    ? <span className="ok">{t('adaptation.verified')}</span>
                    : <span className="warn">{t('adaptation.unverified')}</span>}
                </dd>
                <dt>{t('copies.summary.location')}</dt>
                <dd className="folder-path" data-ellipsis-tip={copy.copyPath}>{copy.copyPath}</dd>
              </dl>
              <div className="copy-list-actions">
                {copy.folderMissing && (
                  <button type="button" className="button button-primary" onClick={() => onRelocate(copy.id)}>{t('copies.relocate')}</button>
                )}
                {!current && (
                  <button type="button" className={copy.folderMissing ? 'button' : 'button button-primary'} onClick={() => onSelect(copy.id)}>
                    {t('copies.list.select')}
                  </button>
                )}
                <button type="button" className="button" onClick={() => onSelect(copy.id, true)}>{t('side.details')}</button>
              </div>
            </article>
          );
        })}
        <button type="button" className="button copy-list-add" onClick={onAdd}>{t('copies.add')}</button>
        <button type="button" className="button copy-list-add" onClick={onAddExisting}>{t('copies.addExisting')}</button>
      </div>
    </Sheet>
  );
}
