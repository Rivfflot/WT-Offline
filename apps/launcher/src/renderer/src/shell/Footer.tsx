import { useTranslation } from 'react-i18next';

interface FooterProps {
  readonly launcherVersion: string;
  /** The installed copy's game version; null before installation, or when it is unknown. */
  readonly gameVersion: string | null;
  readonly copyName: string | null;
  /** A newer adaptation pack that this launcher can use, or null. */
  readonly packUpdate: string | null;
  readonly onOpenPackUpdate: () => void;
}

/** Launcher and game versions along the bottom edge; on the right, an available adaptation pack. */
export function Footer({ launcherVersion, gameVersion, copyName, packUpdate, onOpenPackUpdate }: FooterProps) {
  const { t } = useTranslation();
  return (
    <footer className="footer">
      <span>{t('footer.launcher', { version: launcherVersion })}</span>
      <span className="footer-separator">|</span>
      <span className="footer-copy">{copyName ? t('footer.game', { name: copyName, version: gameVersion ?? t('source.versionUnknown') }) : t('footer.notInstalled')}</span>
      {packUpdate && (
        <button type="button" className="footer-update" onClick={onOpenPackUpdate}>
          {t('footer.packUpdate', { version: packUpdate })}
        </button>
      )}
    </footer>
  );
}
