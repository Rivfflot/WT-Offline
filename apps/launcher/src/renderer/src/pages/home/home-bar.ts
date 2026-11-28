import type { TFunction } from 'i18next';
import type { InstallRecord } from '@shared/schemas/install.ts';
import type { BarModel } from '../../shell/bar-model.ts';
import { missingFeatures } from '../copies/missing-features.ts';

/**
 * The bottom bar outside the wizard: install before the first installation, launch after it.
 * Launching (local verification) is not built yet, so the button stays disabled and the detail says so.
 */
export function homeBar(record: InstallRecord | null, t: TFunction, onInstall: () => void): BarModel {
  if (!record) {
    return {
      tone: 'idle',
      title: t('bar.notInstalled'),
      detail: t('bar.notInstalledDetail'),
      primary: { label: t('bar.install'), onClick: onInstall },
    };
  }
  const missing = missingFeatures(record).length;
  return {
    tone: missing ? 'warn' : 'ok',
    title: missing ? t('bar.readyMissing', { count: missing }) : t('bar.ready'),
    detail: t('bar.readyDetail', { version: record.gameVersion ?? t('source.versionUnknown') }),
    primary: { label: t('bar.launch'), disabled: true },
  };
}
