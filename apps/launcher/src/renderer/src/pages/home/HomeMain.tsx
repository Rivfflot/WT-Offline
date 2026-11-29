import { useTranslation } from 'react-i18next';
import type { InstallRecord } from '@shared/schemas/install.ts';

/** The home page's main area: the background art with the title, and before installation the three steps. */
export function HomeMain({ record }: { readonly record: InstallRecord | null }) {
  const { t } = useTranslation();
  if (record) {
    return (
      <div className="hero">
        <div className="hero-kicker">{t('home.installedKicker', { version: record.gameVersion ?? t('source.versionUnknown') })}</div>
        <h1 className="hero-title">{t('app.title')}</h1>
      </div>
    );
  }
  return (
    <div className="hero">
      <div className="hero-kicker">{t('home.kicker')}</div>
      <h1 className="hero-title">{t('app.title')}</h1>
      <p className="hero-body">{t('home.body')}</p>
      <ol className="welcome-steps">
        <li><b>{t('home.steps.choose')}</b>{t('home.steps.chooseBody')}</li>
        <li><b>{t('home.steps.method')}</b>{t('home.steps.methodBody')}</li>
        <li><b>{t('home.steps.check')}</b>{t('home.steps.checkBody')}</li>
      </ol>
    </div>
  );
}
