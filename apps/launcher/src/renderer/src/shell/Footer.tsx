import { useTranslation } from 'react-i18next';

interface FooterProps {
  readonly launcherVersion: string;
  /** The installed copy's game version; null before installation, or when it is unknown. */
  readonly gameVersion: string | null;
  readonly copyName: string | null;
}

/** Launcher and game versions along the bottom edge. */
export function Footer({ launcherVersion, gameVersion, copyName }: FooterProps) {
  const { t } = useTranslation();
  return (
    <footer className="footer">
      <span>{t('footer.launcher', { version: launcherVersion })}</span>
      <span className="footer-separator">|</span>
      <span>{copyName ? t('footer.game', { name: copyName, version: gameVersion ?? t('source.versionUnknown') }) : t('footer.notInstalled')}</span>
    </footer>
  );
}
