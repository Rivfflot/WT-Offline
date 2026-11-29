import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { InstallRecord, PatchFeature } from '@shared/schemas/install.ts';
import { Sheet } from '../../components/Sheet.tsx';
import { featureName } from '../../features.ts';
import { ipcInvoke } from '../../ipc.ts';
import { isVerified } from '../../versions.ts';

interface FeatureStatusProps {
  readonly record: InstallRecord;
  readonly supportedVersions: readonly string[];
  readonly onError: (error: unknown) => void;
}

/** Every feature the patches cover, grouped by inventory section, with what the copy lacks and why. */
export function FeatureStatus({ record, supportedVersions, onError }: FeatureStatusProps) {
  const { t, i18n } = useTranslation();
  const [features, setFeatures] = useState<PatchFeature[] | null>(null);

  useEffect(() => {
    let current = true;
    ipcInvoke('install:listFeatures')
      .then((list) => current && setFeatures(list))
      .catch((error: unknown) => current && onError(error));
    return () => {
      current = false;
    };
  }, [onError]);

  const unavailable = new Map<string, string[]>();
  for (const patch of record.unavailablePatches) {
    for (const tag of patch.features) unavailable.set(tag, [...(unavailable.get(tag) ?? []), patch.patchId]);
  }
  const available = isVerified(record.gameVersion, supportedVersions)
    ? t('copies.features.verifiedOn', { version: record.gameVersion })
    : t('copies.features.passedCheck');
  const sections = groupBySection(features ?? []);

  return (
    <Sheet
      title={t('copies.sections.features')}
      aside={unavailable.size === 0 ? t('copies.features.allAvailable') : t('copies.features.someMissing', { count: unavailable.size })}
      foot={<span>{t('copies.features.checkedAt', { time: new Date(record.installedAt).toLocaleString(i18n.language) })}</span>}
    >
      <p className="lead">{t('copies.features.lead')}</p>
      {sections.map(([section, list]) => (
        <div key={section} className="feature-group">
          <h3>{section} · {t(`featureSections.${section}`, { defaultValue: section })}</h3>
          {list.map((feature) => {
            const failed = unavailable.get(feature.tag);
            return (
              <div key={feature.tag} className="feature">
                <span className={failed ? 'warn' : 'ok'} aria-hidden="true">{failed ? '⚠' : '✓'}</span>
                <span>
                  {featureName(t, feature.tag)}
                  {feature.essential && <> <span className="tag">{t('copies.features.essential')}</span></>}
                </span>
                <span className={failed ? 'feature-note feature-note-warning' : 'feature-note'}>
                  {failed ? t('copies.features.unavailable', { patches: failed.join(', ') }) : available}
                </span>
              </div>
            );
          })}
        </div>
      ))}
    </Sheet>
  );
}

/** Features by the inventory section letter before the dash in their tag, sections in order. */
function groupBySection(features: readonly PatchFeature[]): Array<[string, PatchFeature[]]> {
  const groups = new Map<string, PatchFeature[]>();
  for (const feature of features) {
    const section = feature.tag.split('-')[0] ?? '';
    groups.set(section, [...(groups.get(section) ?? []), feature]);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}
