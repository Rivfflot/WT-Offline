import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Notice } from '../../components/Notice.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ipcInvoke } from '../../ipc.ts';
import type { AppUpdateState } from '../../shell/useAppUpdate.ts';
import { AppUpdateSection } from './AppUpdateSection.tsx';
import type { PatchPackState } from '../../shell/usePatchPack.ts';

const HOMEPAGE_URL = 'https://wto-project.net';
const DISCORD_INVITE_URL = 'https://discord.gg/P566xWNpEs';

interface AboutPageProps {
  readonly launcherVersion: string;
  readonly supportedVersions: readonly string[];
  readonly patchPack: PatchPackState;
  readonly appUpdate: AppUpdateState;
  readonly loggingEnabled: boolean;
  readonly onError: (error: unknown) => void;
}

/** The launcher's version, the game versions it supports, updates, community links, log export, and the project statement. */
export function AboutPage({ launcherVersion, supportedVersions, patchPack, appUpdate, loggingEnabled, onError }: AboutPageProps) {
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
      <div className="about-columns">
        <div className="about-column">
          <AppUpdateSection state={appUpdate} />
          <PatchPackSection state={patchPack} />
        </div>
        <div className="about-column">
          <HomepageSection />
          <CommunitySection />
          <FeedbackLogsSection loggingEnabled={loggingEnabled} onError={onError} />
          <section className="about-card">
            <h3 className="about-card-title">{t('about.statement')}</h3>
            <p className="about-card-meta">{t('about.statementBody')}</p>
          </section>
        </div>
      </div>
    </Sheet>
  );
}

function HomepageSection() {
  const { t } = useTranslation();
  return (
    <section className="about-card">
      <div className="about-card-head">
        <h3 className="about-card-title">{t('about.homepage.title')}</h3>
        <div className="about-card-actions">
          <a className="button" href={HOMEPAGE_URL} target="_blank" rel="noreferrer">
            {t('about.homepage.open')}
          </a>
        </div>
      </div>
      <p className="about-card-meta">{t('about.homepage.hint')}</p>
    </section>
  );
}

function CommunitySection() {
  const { t } = useTranslation();
  return (
    <section className="about-card">
      <div className="about-card-head">
        <h3 className="about-card-title">{t('about.community.discord')}</h3>
        <div className="about-card-actions">
          <a className="button" href={DISCORD_INVITE_URL} target="_blank" rel="noreferrer">
            {t('about.community.openDiscord')}
          </a>
        </div>
      </div>
      <p className="about-card-meta">{t('about.community.discordHint')}</p>
    </section>
  );
}

function FeedbackLogsSection({ loggingEnabled, onError }: {
  readonly loggingEnabled: boolean;
  readonly onError: (error: unknown) => void;
}) {
  const { t } = useTranslation();
  const [exporting, setExporting] = useState(false);
  const [savedPath, setSavedPath] = useState<string | null>(null);

  async function save(): Promise<void> {
    setExporting(true);
    setSavedPath(null);
    try {
      const result = await ipcInvoke('app:exportDiagnostics');
      setSavedPath(result.path);
    } catch (error) {
      onError(error);
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="about-card">
      <div className="about-card-head">
        <h3 className="about-card-title">{t('about.feedback.title')}</h3>
        <div className="about-card-actions">
          <button type="button" className="button" disabled={exporting} onClick={() => { void save(); }}>
            {t('about.feedback.exportButton')}
          </button>
        </div>
      </div>
      <p className="about-card-meta">{t('about.feedback.exportHint')}</p>
      {!loggingEnabled && <p className="small">{t('settings.diagnostics.loggingDisabledNotice')}</p>}
      {savedPath && <p className="small" role="status">{t('settings.diagnostics.saved', { path: savedPath })}</p>}
    </section>
  );
}

function PatchPackSection({ state }: { readonly state: PatchPackState }) {
  const { t } = useTranslation();
  const { active, check, busy } = state;
  const current = active === null
    ? '…'
    : active.source === 'downloaded'
      ? t('about.pack.downloaded', { version: active.version })
      : active.version
        ? t('about.pack.bundledVersion', { version: active.version })
        : t('about.pack.bundled');
  return (
    <section className="about-card">
      <div className="about-card-head">
        <h3 className="about-card-title">{t('about.pack.title')}</h3>
        <div className="about-card-actions">
          <button type="button" className="button" disabled={busy !== null} onClick={state.checkNow}>
            {busy === 'checking' ? t('about.pack.checking') : t('about.pack.checkButton')}
          </button>
          {active?.source === 'downloaded' && (
            <button type="button" className="button" disabled={busy !== null} onClick={state.useBundled}>
              {t('about.pack.useBundled')}
            </button>
          )}
        </div>
      </div>
      <p className="about-card-meta">
        <span className="about-card-label">{t('about.pack.current')}</span>
        {' · '}
        {current}
      </p>
      <p className="small">{t('about.pack.currentHint')}</p>
      {busy === 'applying' && <p className="small">{t('about.pack.applying')}</p>}
      {state.applyFailure && <Notice tone="error"><p>{t(`about.pack.applyFailed.${state.applyFailure}`)}</p></Notice>}
      {check && busy !== 'checking' && <CheckResult state={state} />}
    </section>
  );
}

function CheckResult({ state }: { readonly state: PatchPackState }) {
  const { t } = useTranslation();
  const check = state.check;
  if (!check) return null;
  const latest = check.latest;
  switch (check.status) {
    case 'up_to_date':
      return <Notice tone="info"><p>{latest ? t('about.pack.upToDate', { version: latest.version }) : t('about.pack.noneReleased')}</p></Notice>;
    case 'available':
      return (
        <Notice tone="info">
          <p>{t('about.pack.available', { version: latest?.version ?? '', versions: latest?.gameVersions.join(', ') ?? '' })}</p>
          <p className="small">{t('about.pack.availableHint')}</p>
          <button type="button" className="button button-primary" disabled={state.busy !== null} onClick={state.apply}>
            {t('about.pack.apply', { version: latest?.version ?? '' })}
          </button>
        </Notice>
      );
    case 'needs_app_update':
      return <Notice tone="warning"><p>{t('about.pack.needsAppUpdate', { version: latest?.version ?? '', app: latest?.minAppVersion ?? '' })}</p></Notice>;
    case 'failed':
      return <Notice tone="error"><p>{t(`about.pack.checkFailed.${check.problem ?? 'contents'}`)}</p></Notice>;
  }
}
