import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { InstallRecord } from '@shared/schemas/install.ts';
import type { CurrencyEdits, SaveDetails, SaveList } from '@shared/schemas/saves.ts';
import { Row } from '../../components/Row.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ipcInvoke } from '../../ipc.ts';
import type { SaveSection } from '../../shell/navigation.ts';

interface SavesPageProps {
  readonly copy: InstallRecord;
  readonly section: SaveSection;
  readonly readOnly: boolean;
  readonly onError: (error: unknown) => void;
}

const CURRENCIES = ['silverLions', 'goldenEagles', 'gjnCents', 'freeRp'] as const;

export function SavesPage({ copy, section, readOnly, onError }: SavesPageProps) {
  const { t, i18n } = useTranslation();
  const [list, setList] = useState<SaveList | null>(null);
  const [details, setDetails] = useState<SaveDetails | null>(null);
  const [creating, setCreating] = useState(false);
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
    ipcInvoke('saves:create', { copyId: copy.id, login: String(data.get('login') ?? ''), password, nick: String(data.get('nick') ?? '') })
      .then((next) => { setList(next); setCreating(false); })
      .catch(onError)
      .finally(() => setSaving(false));
  };
  const submitEdits = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!userId) return;
    const data = new FormData(event.currentTarget);
    const values: CurrencyEdits = {};
    for (const name of CURRENCIES) {
      const value = String(data.get(name) ?? '').trim();
      if (value) values[name] = name === 'gjnCents' ? Math.round(Number(value) * 100) : Number(value);
    }
    if (Object.keys(values).length === 0) return;
    setSaving(true);
    setMessage('');
    ipcInvoke('saves:editCurrencies', { copyId: copy.id, userId, values })
      .then((updated) => {
        setDetails(updated);
        setList((current) => current && { ...current, saves: current.saves.map((save) => save.userId === userId ? updated.save : save) });
        setMessage(t('saves.saved'));
      })
      .catch(onError)
      .finally(() => setSaving(false));
  };

  const title = t(`saves.sections.${section}`);
  if (section === 'list') {
    return (
      <Sheet title={title} aside={copy.name}>
        {readOnly && <p className="small">{t('saves.readOnly')}</p>}
        <button type="button" className="button button-primary" disabled={readOnly || creating} onClick={() => {
          setMessage('');
          setCreating(true);
        }}>{t('saves.create')}</button>
        {creating && (
          <form className="maintenance-confirm" onSubmit={submitNew}>
            <Row label={t('saves.login')}><input className="input" aria-label={t('saves.login')} autoComplete="username" name="login" required /></Row>
            <Row label={t('saves.nick')}><input className="input" aria-label={t('saves.nick')} name="nick" required /></Row>
            <Row label={t('saves.password')}><input className="input" aria-label={t('saves.password')} type="password" autoComplete="new-password" name="password" required /></Row>
            <Row label={t('saves.confirmPassword')}><input className="input" aria-label={t('saves.confirmPassword')} type="password" autoComplete="new-password" name="confirm" required /></Row>
            {message && <p className="error-text" role="alert">{message}</p>}
            <div className="copy-list-actions">
              <button type="button" className="button" disabled={saving} onClick={() => setCreating(false)}>{t('wizard.cancel')}</button>
              <button type="submit" className="button button-primary" disabled={saving || readOnly}>{t('saves.create')}</button>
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
                <dt>{t('saves.silverLions')}</dt><dd>{save.currencies ? format.format(save.currencies.silverLions) : '—'}</dd>
                <dt>{t('saves.vehicles')}</dt><dd>{format.format(save.vehicleCount)}</dd>
                <dt>{t('saves.battles')}</dt><dd>{format.format(save.battleCount)}</dd>
                <dt>{t('saves.lastBattle')}</dt><dd>{date(save.lastBattle)}</dd>
              </dl>
              {save.userId !== list.current && (
                <button type="button" className="button" onClick={() => {
                  ipcInvoke('saves:setCurrent', { copyId: copy.id, userId: save.userId }).then(setList).catch(onError);
                }}>{t('copies.list.select')}</button>
              )}
            </article>
          ))}
        </div>
      </Sheet>
    );
  }

  if (!details) return <Sheet title={title} aside={copy.name}><p className="lead">{t(userId ? 'saves.loading' : 'saves.empty')}</p></Sheet>;
  const { save } = details;
  return (
    <Sheet title={title} aside={save.nick}>
      {section === 'overview' && (
        <>
          {readOnly && <p className="small">{t('saves.readOnly')}</p>}
          <Row label={t('saves.login')}>{save.login}</Row>
          <Row label={t('saves.premiumDays')}>{format.format(save.premiumDays)}</Row>
          <Row label={t('saves.vehicles')}>{format.format(save.vehicleCount)}</Row>
          <Row label={t('saves.battles')}>{format.format(save.battleCount)}</Row>
          <form key={save.userId} onSubmit={submitEdits}>
            {CURRENCIES.map((name) => (
              <Row key={name} label={t(`saves.${name}`)}>
                <span>{save.currencies ? format.format(name === 'gjnCents' ? save.currencies[name] / 100 : save.currencies[name]) : '—'}</span>
                <input className="input" type="number" step={name === 'gjnCents' ? '0.01' : '1'} min="0" name={name}
                  aria-label={t(`saves.${name}`)} disabled={readOnly || saving} />
              </Row>
            ))}
            <button type="submit" className="button button-primary" disabled={readOnly || saving}>{t('saves.apply')}</button>
            {message && <p className="small" role="status">{message}</p>}
          </form>
        </>
      )}
      {section === 'battles' && (
        details.battles.length === 0 ? <p className="lead">{t('saves.noBattles')}</p> : details.battles.map((battle) => (
          <Row key={battle.id} label={battle.mission || battle.mode} hint={date(battle.time)}>
            <span>{battle.won === null ? '—' : t(battle.won ? 'saves.win' : 'saves.loss')}</span>
            <span>{t('saves.battleRewards', { sl: format.format(battle.silverLions), rp: format.format(battle.researchPoints) })}</span>
            <span>{battle.vehicles.join(', ')}</span>
          </Row>
        ))
      )}
      {section === 'vehicles' && (
        <>
          <Row label={t('saves.owned')}>{details.owned.length ? details.owned.join(', ') : '—'}</Row>
          <Row label={t('saves.research')}>{details.research.length ? details.research.map(({ name, points }) => `${name} · ${format.format(points)}`).join(', ') : '—'}</Row>
        </>
      )}
    </Sheet>
  );
}
