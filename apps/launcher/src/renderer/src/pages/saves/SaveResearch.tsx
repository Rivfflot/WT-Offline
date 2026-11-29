import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ResearchBranch, ResearchOperation, SaveResearch as ResearchData } from '@shared/schemas/saves.ts';
import { Row } from '../../components/Row.tsx';
import { ipcInvoke } from '../../ipc.ts';

interface Props {
  readonly copyId: string;
  readonly userId: string;
  readonly readOnly: boolean;
  readonly onError: (error: unknown) => void;
}

const ACTIONS = ['research', 'purchase', 'equipment'] as const;

export function SaveResearch({ copyId, userId, readOnly, onError }: Props) {
  const { t, i18n } = useTranslation();
  const [research, setResearch] = useState<ResearchData | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const keys = { copyId, userId };

  useEffect(() => {
    let mounted = true;
    ipcInvoke('saves:research', { copyId, userId }).then((result) => {
      if (mounted) setResearch(result);
    }).catch(onError);
    return () => { mounted = false; };
  }, [copyId, userId, onError]);

  function choose(branch: ResearchBranch | undefined): void {
    if (!branch) return;
    setBusy(true);
    setDone(false);
    ipcInvoke('saves:research', { ...keys, branch }).then(setResearch).catch(onError).finally(() => setBusy(false));
  }

  function run(action: ResearchOperation): void {
    if (!research?.selected) return;
    setBusy(true);
    setDone(false);
    ipcInvoke('saves:editResearch', { ...keys, branch: research.selected, action }).then((result) => {
      setResearch(result);
      setDone(true);
    }).catch(onError).finally(() => setBusy(false));
  }

  if (!research) return <p className="lead">{t('saves.loading')}</p>;
  const selected = research.selected;
  if (!selected) return <p className="lead">{t('saves.tree.empty')}</p>;
  const countries = [...new Set(research.branches.map(({ country }) => country))];
  const types = research.branches.filter(({ country }) => country === selected.country);
  const ranks = [...new Set(research.vehicles.map(({ rank }) => rank))];
  const number = new Intl.NumberFormat(i18n.language);
  return (
    <>
      <Row label={t('saves.tree.branch')}>
        <select aria-label={t('saves.tree.country')} className="select" disabled={busy} value={selected.country} onChange={(event) => {
          const country = event.target.value;
          const branches = research.branches.filter((branch) => branch.country === country);
          choose(branches.find(({ type }) => type === selected.type) ?? branches[0]);
        }}>
          {countries.map((country) => <option value={country} key={country}>{t(`saves.tree.countries.${country}`, country)}</option>)}
        </select>
        <select aria-label={t('saves.tree.type')} className="select" disabled={busy} value={selected.type} onChange={(event) => choose({ country: selected.country, type: event.target.value })}>
          {types.map(({ type }) => <option value={type} key={type}>{t(`saves.tree.types.${type}`, type)}</option>)}
        </select>
      </Row>
      <Row label={t('saves.tree.actions')}>
        {ACTIONS.map((action) => <button type="button" className="button" key={action} disabled={busy || readOnly} onClick={() => run(action)}>
          {t(`saves.tree.${action}`)}
        </button>)}
      </Row>
      {readOnly && <p className="small">{t('saves.readOnly')}</p>}
      {done && <p className="small" role="status">{t('saves.saved')}</p>}
      {ranks.map((rank) => (
        <section key={rank} className="save-research-group">
          <h3 className="section-title">{t('saves.tree.rank', { rank })}</h3>
          <div className="copy-list">
            {research.vehicles.filter((vehicle) => vehicle.rank === rank).map((vehicle) => (
              <article key={vehicle.name} className="copy-list-card">
                <strong>{vehicle.name}</strong>
                <span>{vehicle.owned ? t('saves.tree.owned') : t('saves.tree.points', { earned: number.format(vehicle.points), needed: number.format(vehicle.needed) })}</span>
              </article>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
