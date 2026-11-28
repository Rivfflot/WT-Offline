import { useTranslation } from 'react-i18next';
import { Sheet } from '../../components/Sheet.tsx';

/** The launcher's version, the game versions it supports, and the project statement. */
export function AboutPage({ launcherVersion, supportedVersions }: { readonly launcherVersion: string; readonly supportedVersions: readonly string[] }) {
  const { t } = useTranslation();
  return (
    <Sheet title={t('nav.about')}>
      <div className="about-head">
        <div className="about-word">WT<span>OFFLINE</span></div>
        <div className="about-versions">
          {t('about.launcher', { version: launcherVersion })}
          <br />
          {t('about.supported', { versions: supportedVersions.join(', ') })}
        </div>
      </div>
      <h3 className="section-title">{t('about.statement')}</h3>
      <p className="lead">{t('about.statementBody')}</p>
    </Sheet>
  );
}
