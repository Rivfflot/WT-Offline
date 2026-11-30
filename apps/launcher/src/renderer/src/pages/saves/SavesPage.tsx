import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { InstallRecord } from '@shared/schemas/install.ts';
import type { AccountEdits, CurrencyEdits, SaveDetails, SaveList, SaveTransfer } from '@shared/schemas/saves.ts';
import { Row } from '../../components/Row.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ipcInvoke } from '../../ipc.ts';
import type { SaveSection } from '../../shell/navigation.ts';
import { OfficialSaveImport } from './OfficialSaveImport.tsx';
import { SaveAvatarField } from './SaveAvatarField.tsx';
import { SaveResearch } from './SaveResearch.tsx';
import { SaveBackups } from './SaveBackups.tsx';

interface SavesPageProps {
  readonly copy: InstallRecord;
  readonly copies: readonly InstallRecord[];
  readonly section: SaveSection;
  readonly readOnly: boolean;
  readonly onError: (error: unknown) => void;
}

const CURRENCIES = ['silverLions', 'goldenEagles', 'gjnCents', 'freeRp'] as const;

export function SavesPage({ copy, copies, section, readOnly, onError }: SavesPageProps) {
  const { t, i18n } = useTranslation();
  const [list, setList] = useState<SaveList | null>(null);
  const [details, setDetails] = useState<SaveDetails | null>(null);
  const [creating, setCreating] = useState(false);
  const [source, setSource] = useState<SaveTransfer['source'] | null>(null);
  const [selectingSource, setSelectingSource] = useState(false);
  const [other, setOther] = useState<{ copyId: string; saves: SaveList['saves'] } | null>(null);
  const [deleting, setDeleting] = useState<SaveList['saves'][number] | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const userId = list?.current ?? null;

  useEffect(() => {
    let mounted = true;
    ipcInvoke('saves:list', { copyId: copy.id }).then((value) => {
      if (mounted) setList(value);
    }).catch(onError);
    return () => { mounted = false; };
  }, [copy.id, onError]);

  useEffect(() => {
    if (section === 'list' || !userId) return;
    let mounted = true;
    setDetails(null);
    ipcInvoke('saves:details', { copyId: copy.id, userId }).then((value) => {
      if (mounted) setDetails(value);
    }).catch(onError);
    return () => { mounted = false; };
  }, [copy.id, userId, section, onError]);

  const date = (time: number | null): string => time ? new Date(time * 1000).toLocaleString(i18n.language) : '—';
  const format = new Intl.NumberFormat(i18n.language);
  const begin = (from: SaveTransfer['source'] | null): void => {
    setSelectingSource(false);
    setSource(from);
    setMessage('');
    setCreating(true);
  };

  const updateDetails = (updated: SaveDetails): void => {
    setDetails(updated);
    setList((current) => current && { ...current, saves: current.saves.map((save) => save.userId === updated.save.userId ? updated.save : save) });
  };

  const refreshSave = (): void => {
    ipcInvoke('saves:list', { copyId: copy.id }).then(setList).catch(onError);
    if (userId) {
      ipcInvoke('saves:details', { copyId: copy.id, userId }).then(updateDetails).catch(onError);
    }
  };

  const submitNew = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get('password') ?? '');
    if (password !== data.get('confirm')) {
      setMessage(t('saves.passwordMismatch'));
      return;
    }
    setSaving(true);
    setMessage('');
    const request = { copyId: copy.id, login: String(data.get('login') ?? ''), password, nick: String(data.get('nick') ?? '') };
    const operation = source ? ipcInvoke('saves:transfer', { ...request, source }) : ipcInvoke('saves:create', request);
    operation
      .then((next) => { setList(next); setCreating(false); })
      .catch(onError)
      .finally(() => setSaving(false));
  };
  const submitOverview = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!details || !userId) return;
    const data = new FormData(event.currentTarget);

    const nick = String(data.get('nick') ?? '').trim();
    const days = String(data.get('premiumDays') ?? '').trim();
    const avatar = String(data.get('avatar') ?? '');
    const level = String(data.get('level') ?? '').trim();
    const accountEdits: AccountEdits = {};
    if (nick && nick !== details.save.nick) accountEdits.nick = nick;
    if (avatar && avatar !== details.save.avatar) accountEdits.avatar = avatar;
    if (level !== '' && Number(level) !== details.save.level) accountEdits.level = Number(level);
    if (days !== '' && Number(days) !== details.save.premiumDays) accountEdits.premiumDays = Number(days);

    const currencyValues: CurrencyEdits = {};
    for (const name of CURRENCIES) {
      const value = String(data.get(name) ?? '').trim();
      if (value) currencyValues[name] = name === 'gjnCents' ? Math.round(Number(value) * 100) : Number(value);
    }

    const hasAccount = Object.keys(accountEdits).length > 0;
    const hasCurrencies = Object.keys(currencyValues).length > 0;
    if (!hasAccount && !hasCurrencies) return;

    setSaving(true);
    setMessage('');
    (async () => {
      let updated: SaveDetails | null = null;
      if (hasAccount) {
        updated = await ipcInvoke('saves:editAccount', { copyId: copy.id, userId, edits: accountEdits });
      }
      if (hasCurrencies) {
        updated = await ipcInvoke('saves:editCurrencies', { copyId: copy.id, userId, values: currencyValues });
      }
      if (updated) {
        updateDetails(updated);
        setMessage(t('saves.saved'));
      }
    })()
      .catch(onError)
      .finally(() => setSaving(false));
  };

  const title = t(`saves.sections.${section}`);
  if (section === 'list') {
    return (
      <Sheet title={title} aside={copy.name}>
        {readOnly && <p className="small">{t('saves.readOnly')}</p>}
        <div className="copy-list-actions">
          <button type="button" className="button button-primary" disabled={readOnly || creating} onClick={() => begin(null)}>{t('saves.create')}</button>
          <button type="button" className="button" disabled={readOnly || creating || copies.length <= 1} onClick={() => setSelectingSource(!selectingSource)}>
            {t('saves.archive.fromCopy')}
          </button>
          <button type="button" className="button" disabled={readOnly || creating} onClick={() => {
            ipcInvoke('saves:pickArchive').then(({ path }) => { if (path) begin({ kind: 'file', path }); }).catch(onError);
          }}>{t('saves.archive.import')}</button>
        </div>
        {selectingSource && (
          <div className="maintenance-confirm">
            <Row label={t('saves.archive.sourceCopy')}>
              <select className="select" aria-label={t('saves.archive.sourceCopy')} value={other?.copyId ?? ''} onChange={(event) => {
                const copyId = event.target.value;
                if (!copyId) { setOther(null); return; }
                setOther({ copyId, saves: [] });
                ipcInvoke('saves:list', { copyId }).then(({ saves }) =>
                  setOther((previous) => previous?.copyId === copyId ? { copyId, saves } : previous)).catch(onError);
              }}>
                <option value="">{t('folder.none')}</option>
                {copies.filter(({ id }) => id !== copy.id).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </Row>
            {other?.saves.map((save) => (
              <button key={save.userId} type="button" className="button" onClick={() => begin({ kind: 'save', copyId: other.copyId, userId: save.userId })}>
                {save.nick} · {save.login}
              </button>
            ))}
            {other && other.saves.length === 0 && <p className="small">{t('saves.empty')}</p>}
          </div>
        )}
        {creating && (
          <form className="maintenance-confirm" onSubmit={submitNew}>
            <Row label={t('saves.login')}><input className="input" aria-label={t('saves.login')} autoComplete="username" name="login" required /></Row>
            <Row label={t('saves.nick')}><input className="input" aria-label={t('saves.nick')} name="nick" required /></Row>
            <Row label={t('saves.password')}><input className="input" aria-label={t('saves.password')} type="password" autoComplete="new-password" name="password" required /></Row>
            <Row label={t('saves.confirmPassword')}><input className="input" aria-label={t('saves.confirmPassword')} type="password" autoComplete="new-password" name="confirm" required /></Row>
            {message && <p className="error-text" role="alert">{message}</p>}
            <div className="copy-list-actions">
              <button type="button" className="button" disabled={saving} onClick={() => setCreating(false)}>{t('wizard.cancel')}</button>
              <button type="submit" className="button button-primary" disabled={saving || readOnly}>{t(source ? 'saves.archive.transfer' : 'saves.create')}</button>
            </div>
          </form>
        )}
        {list?.saves.length === 0 && <p className="lead">{t('saves.empty')}</p>}
        <div className="copy-list saves-list">
          {list?.saves.map((save) => (
            <article key={save.userId} className={save.userId === list.current ? 'copy-list-card copy-list-current' : 'copy-list-card'}>
              <div className="copy-list-heading">
                <strong>{save.nick}</strong>
                {save.userId === list.current && <span className="ok">{t('copies.list.current')}</span>}
              </div>
              <dl className="kv">
                <dt>{t('saves.login')}</dt><dd>{save.login}</dd>
                <dt>{t('saves.level')}</dt><dd>{save.level === null ? '—' : format.format(save.level)}</dd>
                <dt>{t('saves.silverLions')}</dt><dd>{save.currencies ? format.format(save.currencies.silverLions) : '—'}</dd>
                <dt>{t('saves.vehicles')}</dt><dd>{format.format(save.vehicleCount)}</dd>
                <dt>{t('saves.battles')}</dt><dd>{format.format(save.battleCount)}</dd>
                <dt>{t('saves.lastBattle')}</dt><dd>{date(save.lastBattle)}</dd>
              </dl>
              <div className="copy-list-actions">
                {save.userId !== list.current && (
                  <button type="button" className="button" onClick={() => {
                    ipcInvoke('saves:setCurrent', { copyId: copy.id, userId: save.userId }).then(setList).catch(onError);
                  }}>{t('copies.list.select')}</button>
                )}
                <button type="button" className="button" disabled={readOnly || creating} onClick={() => begin({ kind: 'save', copyId: copy.id, userId: save.userId })}>
                  {t('saves.archive.copy')}
                </button>
                <button type="button" className="button" onClick={() => ipcInvoke('saves:export', { copyId: copy.id, userId: save.userId }).catch(onError)}>
                  {t('saves.archive.export')}
                </button>
                <button type="button" className="button" disabled={readOnly || saving} onClick={() => setDeleting(save)}>
                  {t('saves.archive.delete')}
                </button>
              </div>
            </article>
          ))}
        </div>
        {deleting && (
          <div className="maintenance-confirm">
            <p>{t('saves.archive.confirmDelete', { name: deleting.nick })}</p>
            <div className="copy-list-actions">
              <button type="button" className="button" disabled={saving} onClick={() => setDeleting(null)}>{t('wizard.cancel')}</button>
              <button type="button" className="button button-primary" disabled={readOnly || saving} onClick={() => {
                setSaving(true);
                ipcInvoke('saves:delete', { copyId: copy.id, userId: deleting.userId }).then((next) => {
                  setList(next);
                  setDeleting(null);
                }).catch(onError).finally(() => setSaving(false));
              }}>{t('saves.archive.delete')}</button>
            </div>
          </div>
        )}
      </Sheet>
    );
  }

  if (!details) return <Sheet title={title} aside={copy.name}><p className="lead">{t(userId ? 'saves.loading' : 'saves.empty')}</p></Sheet>;
  const { save } = details;
  const language = i18n.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  const vehicleSeparator = language === 'zh' ? '、' : ', ';
  const overviewKey = JSON.stringify([
    copy.id,
    save.userId,
    save.nick,
    save.avatar,
    save.level,
    save.premiumDays,
    save.currencies?.silverLions,
    save.currencies?.goldenEagles,
    save.currencies?.gjnCents,
    save.currencies?.freeRp,
  ]);
  return (
    <Sheet title={title} aside={save.nick}>
      {section === 'overview' && (
        <>
          {readOnly && <p className="small">{t('saves.readOnly')}</p>}
          <Row label={t('saves.login')}>{save.login}</Row>
          <Row label={t('saves.vehicles')}>{format.format(save.vehicleCount)}</Row>
          <Row label={t('saves.battles')}>{format.format(save.battleCount)}</Row>
          <form key={overviewKey} onSubmit={submitOverview}>
            <Row label={t('saves.nick')}>
              <input className="input" aria-label={t('saves.nick')} name="nick" defaultValue={save.nick} disabled={readOnly || saving} required />
            </Row>
            <SaveAvatarField copyId={copy.id} avatar={save.avatar} disabled={readOnly || saving} onError={onError} />
            <Row label={t('saves.level')}>
              {details.maxLevel === null ? '—' : (
                <input className="input" aria-label={t('saves.level')} type="number" min="0" max={details.maxLevel}
                  step="1" name="level" defaultValue={save.level ?? ''} disabled={readOnly || saving} />
              )}
            </Row>
            <Row label={t('saves.premiumDays')}>
              <input className="input" aria-label={t('saves.premiumDays')} type="number" min="0" step="1"
                name="premiumDays" defaultValue={save.premiumDays} disabled={readOnly || saving} />
            </Row>
            {CURRENCIES.map((name) => (
              <Row key={name} label={t(`saves.${name}`)}>
                <span>{save.currencies ? format.format(name === 'gjnCents' ? save.currencies[name] / 100 : save.currencies[name]) : '—'}</span>
                <input className="input" type="number" step={name === 'gjnCents' ? '0.01' : '1'} min="0" name={name}
                  aria-label={t(`saves.${name}`)} disabled={readOnly || saving} />
              </Row>
            ))}
            <div className="save-overview-actions">
              <button type="submit" className="button button-primary" disabled={readOnly || saving}>{t('saves.apply')}</button>
              {message && <p className="small" role="status">{message}</p>}
            </div>
          </form>
        </>
      )}
      {section === 'battles' && (
        details.battles.length === 0 ? <p className="lead">{t('saves.noBattles')}</p> : details.battles.map((battle) => {
          const missionText = battle.missionName[language] || battle.mission || battle.mode;
          const vehiclesText = battle.vehicleNames.map((entry) => entry[language]).join(vehicleSeparator);
          return (
            <Row key={battle.id} label={missionText} hint={date(battle.time)}>
              <div className="battle-row">
                <div className="battle-summary">
                  <span className={battle.won === true ? 'ok' : battle.won === false ? 'warn' : undefined}>
                    {battle.won === null ? '—' : t(battle.won ? 'saves.win' : 'saves.loss')}
                  </span>
                  <span>{t('saves.battleRewards', { sl: format.format(battle.silverLions), rp: format.format(battle.researchPoints) })}</span>
                </div>
                {vehiclesText && <div className="battle-vehicles">{vehiclesText}</div>}
              </div>
            </Row>
          );
        })
      )}
      {section === 'official' && (
        <OfficialSaveImport key={save.userId} copyId={copy.id} userId={save.userId} readOnly={readOnly} onError={onError} onImported={refreshSave} />
      )}
      {section === 'backup' && <SaveBackups key={save.userId} copyId={copy.id} userId={save.userId} readOnly={readOnly} onError={onError} onRestored={updateDetails} />}
      {section === 'vehicles' && <SaveResearch key={save.userId} copyId={copy.id} userId={save.userId} readOnly={readOnly} onError={onError} />}
    </Sheet>
  );
}
