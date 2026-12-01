import { useTranslation } from 'react-i18next';
import { BACKGROUND_RANDOM, type BackgroundPicture } from '@shared/schemas/background.ts';
import { UpdateMirrorUrlSchema, type Settings } from '@shared/schemas/settings.ts';
import { Row } from '../../components/Row.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ipcInvoke } from '../../ipc.ts';
import { backgroundLabel } from '../../shell/background-label.ts';
import { LanguageMenu } from '../../shell/LanguageMenu.tsx';

interface GeneralSettingsProps {
  readonly settings: Settings;
  readonly appUpdatesSupported: boolean;
  readonly pictures: readonly BackgroundPicture[];
  readonly onError: (error: unknown) => void;
}

/** General launcher settings: language and background picture. */
export function GeneralSettings({ settings, appUpdatesSupported, pictures, onError }: GeneralSettingsProps) {
  const { t } = useTranslation();
  const update = (patch: Partial<Settings>): void => {
    ipcInvoke('settings:update', patch).catch(onError);
  };
  const official = pictures.filter((picture) => picture.source === 'official');
  const game = pictures.filter((picture) => picture.source === 'game');
  const thumb = (picture: BackgroundPicture) => (
    <button
      key={picture.key}
      type="button"
      className={settings.background === picture.key ? 'thumb thumb-selected' : 'thumb'}
      style={{ backgroundImage: `url("${picture.thumbnailUrl}")` }}
      title={backgroundLabel(t, picture)}
      onClick={() => update({ background: picture.key })}
    >
      <span>{backgroundLabel(t, picture)}</span>
    </button>
  );
  return (
    <Sheet title={t('settings.sections.general')}>
      <Row label={t('settings.language')} hint={t('settings.languageHint')}>
        <LanguageMenu value={settings.language} onError={onError} plain />
      </Row>
      <Row label={t('settings.windowClose')}>
        <select className="select" value={settings.windowClose} onChange={(event) => update({ windowClose: event.target.value === 'tray' ? 'tray' : 'quit' })}>
          <option value="quit">{t('settings.windowQuit')}</option>
          <option value="tray">{t('settings.windowTray')}</option>
        </select>
      </Row>
      <Row label={t('settings.afterGameStarts')}>
        <select className="select" value={settings.afterGameStarts} onChange={(event) => update({ afterGameStarts: event.target.value === 'keep' ? 'keep' : 'minimize' })}>
          <option value="minimize">{t('settings.windowMinimize')}</option>
          <option value="keep">{t('settings.windowKeep')}</option>
        </select>
      </Row>
      <Row label={t('background.official')} hint={t('background.officialHint')}>
        <label className="check check-inline">
          <input type="checkbox" checked={settings.officialWallpapers} onChange={(event) => update({ officialWallpapers: event.target.checked })} />
          {t('background.officialToggle')}
        </label>
      </Row>
      {appUpdatesSupported && (
        <Row label={t('settings.appUpdates')}>
          <label className="check check-inline">
            <input type="checkbox" checked={settings.checkLauncherUpdatesOnStart} onChange={(event) => update({ checkLauncherUpdatesOnStart: event.target.checked })} />
            {t('settings.appUpdatesToggle')}
          </label>
        </Row>
      )}
      <Row label={t('settings.patchPacks')} hint={t('settings.patchPacksHint')}>
        <label className="check check-inline">
          <input type="checkbox" checked={settings.checkPatchPacksOnStart} onChange={(event) => update({ checkPatchPacksOnStart: event.target.checked })} />
          {t('settings.patchPacksToggle')}
        </label>
      </Row>
      <Row label={t('settings.updateMirror')} hint={t('settings.updateMirrorHint')}>
        <input
          className="select"
          aria-label={t('settings.updateMirror')}
          type="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://…"
          defaultValue={settings.updateMirrorUrl}
          key={settings.updateMirrorUrl}
          onChange={(event) => event.currentTarget.setCustomValidity('')}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
          onBlur={(event) => {
            const input = event.currentTarget;
            const parsed = UpdateMirrorUrlSchema.safeParse(input.value);
            if (!parsed.success) {
              input.setCustomValidity(t('settings.updateMirrorInvalid'));
              input.reportValidity();
              return;
            }
            if (parsed.data !== settings.updateMirrorUrl) update({ updateMirrorUrl: parsed.data });
          }}
        />
      </Row>
      <h3 className="section-title section-title-spaced">{t('background.title')}</h3>
      <p className="small">{t('background.hint')}</p>
      {pictures.length === 0 ? (
        <p className="lead">{t('background.none')}</p>
      ) : (
        <div className="thumbs">
          <button
            type="button"
            className={settings.background === BACKGROUND_RANDOM ? 'thumb thumb-random thumb-selected' : 'thumb thumb-random'}
            onClick={() => update({ background: BACKGROUND_RANDOM })}
          >
            {t('background.random')}
          </button>
          {official.map(thumb)}
          {game.map(thumb)}
        </div>
      )}
    </Sheet>
  );
}
