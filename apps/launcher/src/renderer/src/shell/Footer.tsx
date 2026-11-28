import { useTranslation } from 'react-i18next';

interface FooterProps {
  readonly launcherVersion: string;
  /** The installed copy's game version; null before installation, or when it is unknown. */
  readonly gameVersion: string | null;
  readonly installed: boolean;
}

/** Versions and the project statement along the bottom edge. */
export function Footer({ launcherVersion, gameVersion, installed }: FooterProps) {
  const { t } = useTranslation();
  return (
    <footer className="footer">
      <span>{t('footer.launcher', { version: launcherVersion })}</span>
      <span className="footer-separator">|</span>
      <span>{installed ? t('footer.game', { version: gameVersion ?? t('source.versionUnknown') }) : t('footer.notInstalled')}</span>
      <span className="footer-end">{t('footer.disclaimer')}</span>
    </footer>
  );
}
