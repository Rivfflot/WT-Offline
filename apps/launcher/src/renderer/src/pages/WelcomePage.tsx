import { useTranslation } from 'react-i18next';

/** What the launcher shows before anything is installed. The install wizard starts from here. */
export function WelcomePage() {
  const { t } = useTranslation();
  return (
    <section className="welcome">
      <h2>{t('welcome.title')}</h2>
      <p>{t('welcome.body')}</p>
    </section>
  );
}
