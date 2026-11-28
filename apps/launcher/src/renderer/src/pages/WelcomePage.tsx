import { useTranslation } from 'react-i18next';
import type { InstallRecord } from '@shared/schemas/install.ts';
import { InstallSummary } from './InstallSummary.tsx';

interface WelcomePageProps {
  /** The installed copy, or null before the first installation. */
  readonly record: InstallRecord | null;
  readonly onInstall: () => void;
}

/** The first screen: an invitation to install, or what is installed. */
export function WelcomePage({ record, onInstall }: WelcomePageProps) {
  const { t } = useTranslation();
  if (!record) {
    return (
      <section className="welcome">
        <h2>{t('welcome.title')}</h2>
        <p>{t('welcome.body')}</p>
        <button type="button" className="button button-primary" onClick={onInstall}>{t('welcome.install')}</button>
      </section>
    );
  }
  return (
    <section className="welcome">
      <h2>{t('installed.title')}</h2>
      <InstallSummary record={record} />
      <p className="muted">{t('installed.launchLater')}</p>
      <button type="button" className="button" onClick={onInstall}>{t('installed.reinstall')}</button>
    </section>
  );
}
