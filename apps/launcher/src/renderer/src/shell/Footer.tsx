import { useTranslation } from 'react-i18next';

interface FooterProps {
  readonly launcherVersion: string;
  /** The installed copy's game version; null before installation, or when it is unknown. */
  readonly gameVersion: string | null;
  readonly copyName: string | null;
  /** A newer adaptation pack that this launcher can use, or null. */
  readonly packUpdate: string | null;
  readonly appUpdate: string | null;
  readonly onOpenUpdates: () => void;
}

/** Launcher and game versions along the bottom edge; on the right, available updates. */
export function Footer({ launcherVersion, gameVersion, copyName, packUpdate, appUpdate, onOpenUpdates }: FooterProps) {
  const { t } = useTranslation();
  return (
    <footer className="footer">
      <span>{t('footer.launcher', { version: launcherVersion })}</span>
      <span className="footer-separator">|</span>
      <span className="footer-copy">{copyName ? t('footer.game', { name: copyName, version: gameVersion ?? t('source.versionUnknown') }) : t('footer.notInstalled')}</span>
      {(appUpdate || packUpdate) && (
        <div className="footer-updates">
          {appUpdate && (
            <button type="button" className="footer-update" onClick={onOpenUpdates}>
              {t('footer.appUpdate', { version: appUpdate })}
            </button>
          )}
          {packUpdate && (
            <button type="button" className="footer-update" onClick={onOpenUpdates}>
              {t('footer.packUpdate', { version: packUpdate })}
            </button>
          )}
        </div>
      )}
    </footer>
  );
}
