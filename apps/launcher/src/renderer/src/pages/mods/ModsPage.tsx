import { useCallback, useEffect, useMemo, useState, type DragEvent, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { InstallRecord } from '@shared/schemas/install.ts';
import type { ModIssueView, ModListItem, ModsStateView } from '@shared/schemas/mods.ts';
import { Row } from '../../components/Row.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ipcInvoke } from '../../ipc.ts';
import type { ModsSection } from '../../shell/navigation.ts';

interface Props {
  readonly copy: InstallRecord;
  readonly section: ModsSection;
  readonly readOnly: boolean;
  readonly onError: (error: unknown) => void;
}

function localized(value: string | Readonly<Record<string, string>> | undefined, language: string): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  const exact = value[language];
  if (exact) return exact;
  const prefix = language.split('-')[0];
  if (prefix) {
    const match = Object.entries(value).find(([key]) => key === prefix || key.startsWith(`${prefix}-`));
    if (match?.[1]) return match[1];
  }
  return value.en ?? value['en-US'] ?? Object.values(value)[0] ?? '';
}

export function ModsPage({ copy, section, readOnly, onError }: Props) {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState<ModsStateView | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [presetName, setPresetName] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    setBusy(true);
    ipcInvoke('mods:getState', { copyId: copy.id })
      .then(setState)
      .catch(onError)
      .finally(() => setBusy(false));
  }, [copy.id, onError]);

  useEffect(() => {
    let mounted = true;
    const sync = (): void => {
      ipcInvoke('mods:getState', { copyId: copy.id })
        .then((result) => { if (mounted) setState(result); })
        .catch(onError);
    };
    sync();
    window.addEventListener('focus', sync);
    return () => {
      mounted = false;
      window.removeEventListener('focus', sync);
    };
  }, [copy.id, onError]);

  const runAction = (action: Promise<ModsStateView>, successNotice?: string): void => {
    setBusy(true);
    setNotice(null);
    action
      .then((next) => {
        setState(next);
        if (successNotice) setNotice(successNotice);
      })
      .catch(onError)
      .finally(() => setBusy(false));
  };

  const issuesByMod = useMemo(() => {
    const map = new Map<string, ModIssueView[]>();
    for (const issue of state?.issues ?? []) {
      const list = map.get(issue.modId) ?? [];
      list.push(issue);
      map.set(issue.modId, list);
    }
    return map;
  }, [state]);

  const title = t(`mods.sections.${section}`);
  if (!state) {
    return <Sheet title={title} aside={copy.name}><p className="lead">{t('mods.loading')}</p></Sheet>;
  }

  const disabled = readOnly || busy;
  const enabledCount = state.mods.filter((mod) => state.enabled[mod.id] === true).length;

  const toggleMod = (modId: string, nextEnabled: boolean): void => {
    runAction(ipcInvoke('mods:setEnabled', { copyId: copy.id, modId, enabled: nextEnabled }));
  };

  const reorder = (nextOrder: string[]): void => {
    runAction(ipcInvoke('mods:setOrder', { copyId: copy.id, order: nextOrder }));
  };

  const moveMod = (modId: string, delta: -1 | 1): void => {
    const idx = state.order.indexOf(modId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= state.order.length) return;
    const next = [...state.order];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item!);
    reorder(next);
  };

  const handleDrop = (targetId: string, event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    const sourceId = draggedId;
    setDraggedId(null);
    if (!sourceId || sourceId === targetId || disabled) return;
    const from = state.order.indexOf(sourceId);
    const to = state.order.indexOf(targetId);
    if (from < 0 || to < 0) return;
    const next = [...state.order];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved!);
    reorder(next);
  };

  const savePreset = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    runAction(
      ipcInvoke('mods:savePreset', { copyId: copy.id, name: trimmed }),
      t('mods.presets.saved', { name: trimmed }),
    );
    setPresetName('');
  };

  const pickCustomFolder = (): void => {
    ipcInvoke('dialog:pickFolder', { title: t('mods.repo.pickTitle') })
      .then(({ path }) => {
        if (!path) return;
        runAction(ipcInvoke('mods:setFolder', { copyId: copy.id, path }), t('mods.repo.updated'));
      })
      .catch(onError);
  };

  const resetFolder = (): void => {
    runAction(ipcInvoke('mods:setFolder', { copyId: copy.id, path: null }), t('mods.repo.resetDone'));
  };

  const exportPreset = (presetId: string): void => {
    setBusy(true);
    setNotice(null);
    ipcInvoke('mods:exportPreset', { copyId: copy.id, presetId })
      .then(({ path }) => {
        if (path) setNotice(t('mods.presets.exported', { path }));
      })
      .catch(onError)
      .finally(() => setBusy(false));
  };

  const importPreset = (): void => {
    setBusy(true);
    setNotice(null);
    ipcInvoke('mods:importPreset', { copyId: copy.id })
      .then(({ imported, state: next }) => {
        setState(next);
        if (imported) setNotice(t('mods.presets.imported'));
      })
      .catch(onError)
      .finally(() => setBusy(false));
  };

  const normalizedQuery = query.trim().toLowerCase();
  const visibleMods = normalizedQuery
    ? state.mods.filter((mod) => {
      const displayName = localized(mod.name, i18n.language).toLowerCase();
      return displayName.includes(normalizedQuery)
        || mod.id.toLowerCase().includes(normalizedQuery)
        || mod.author.toLowerCase().includes(normalizedQuery);
    })
    : state.mods;

  const canDrag = !disabled && normalizedQuery.length === 0;

  return (
    <Sheet
      title={title}
      aside={(
        <span className="mods-aside">
          <span>{copy.name} · {t('mods.enabledSummary', { enabled: enabledCount, total: state.mods.length })}</span>
          <span
            className="mods-exp-chip"
            tabIndex={0}
            aria-label={t('mods.experimentalBody', { api: state.apiVersion })}
          >
            <span>{t('mods.experimentalChip')}</span>
            <span className="mods-exp-icon" aria-hidden="true">i</span>
            <span className="mods-exp-popover" role="tooltip">
              <strong>{t('mods.experimentalTitle')}</strong>
              <span>{t('mods.experimentalBody', { api: state.apiVersion })}</span>
            </span>
          </span>
        </span>
      )}
    >
      {readOnly && (
        <div className="mods-banner mods-banner-warn" role="status">
          {t('mods.readOnlyNotice')}
        </div>
      )}

      {notice && (
        <div className="mods-banner mods-banner-ok" role="status">
          {notice}
        </div>
      )}

      {section === 'list' ? (
        <>
          <div className="mods-toolbar">
            <input
              type="search"
              className="input mods-search"
              placeholder={t('mods.searchPlaceholder')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {state.presets.length > 0 && (
              <select
                className="select mods-preset-select"
                aria-label={t('mods.presets.quickSwitch')}
                disabled={disabled}
                value={state.activePresetId ?? ''}
                onChange={(event) => {
                  const id = event.target.value;
                  if (id) runAction(ipcInvoke('mods:applyPreset', { copyId: copy.id, presetId: id }));
                }}
              >
                <option value="">{t('mods.presets.customOption')}</option>
                {state.presets.map((preset) => (
                  <option key={preset.id} value={preset.id}>{preset.name}</option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="button"
              disabled={disabled || state.mods.length < 2}
              onClick={() => runAction(ipcInvoke('mods:autoSort', { copyId: copy.id }), t('mods.autoSorted'))}
            >
              {t('mods.autoSort')}
            </button>
            <button type="button" className="button" disabled={busy} onClick={load}>
              {t('mods.refresh')}
            </button>
            <button type="button" className="button" onClick={() => ipcInvoke('mods:openFolder').catch(onError)}>
              {t('mods.openFolder')}
            </button>
            <button type="button" className="button" onClick={() => ipcInvoke('mods:openDocs', { language: i18n.language }).catch(onError)}>
              {t('mods.openDocs')}
            </button>
          </div>

          {state.discoveryErrors.length > 0 && (
            <div className="mods-issues-box mods-issues-error">
              <div className="mods-issues-title">{t('mods.discoveryErrorsTitle', { count: state.discoveryErrors.length })}</div>
              <ul>
                {state.discoveryErrors.map((err) => (
                  <li key={err.folderName}>
                    <code>{err.folderName}</code>: {err.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {state.issues.length > 0 && (
            <div className={state.hasBlockingErrors ? 'mods-issues-box mods-issues-error' : 'mods-issues-box mods-issues-warn'}>
              <div className="mods-issues-title">
                {state.hasBlockingErrors
                  ? t('mods.blockingIssuesTitle', { count: state.issues.filter((i) => i.severity === 'error').length })
                  : t('mods.issuesTitle', { count: state.issues.length })}
              </div>
              <ul>
                {state.issues.map((issue, idx) => (
                  <li key={`${issue.modId}-${issue.kind}-${idx}`} className={`mods-issue-${issue.severity}`}>
                    <span className="mods-issue-tag">{t(`mods.severity.${issue.severity}`)}</span>
                    <strong>{issue.modId}</strong>: {issue.detail}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {visibleMods.length === 0 ? (
            <div className="mods-empty">
              <p className="lead">{state.mods.length === 0 ? t('mods.emptyTitle') : t('mods.noSearchMatch')}</p>
              {state.mods.length === 0 && (
                <>
                  <p className="mods-hint">{t('mods.emptyHint', { path: state.modsDir })}</p>
                  <button type="button" className="button button-primary" onClick={() => ipcInvoke('mods:openFolder').catch(onError)}>
                    {t('mods.openFolder')}
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="mods-list">
              {visibleMods.map((mod) => {
                const index = state.order.indexOf(mod.id);
                const isEnabled = state.enabled[mod.id] === true;
                const isExpanded = expandedId === mod.id;
                const modIssues = issuesByMod.get(mod.id) ?? [];
                return (
                  <ModCard
                    key={mod.id}
                    mod={mod}
                    index={index}
                    total={state.order.length}
                    enabled={isEnabled}
                    expanded={isExpanded}
                    disabled={disabled}
                    canDrag={canDrag}
                    language={i18n.language}
                    issues={modIssues}
                    onToggle={(next) => toggleMod(mod.id, next)}
                    onMove={(delta) => moveMod(mod.id, delta)}
                    onToggleExpand={() => setExpandedId(isExpanded ? null : mod.id)}
                    onDragStart={() => setDraggedId(mod.id)}
                    onDrop={(event) => handleDrop(mod.id, event)}
                  />
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          <section className="mods-section">
            <h3 className="mods-subheading">{t('mods.presets.heading')}</h3>
            <p className="mods-hint">{t('mods.presets.description')}</p>
            <form className="mods-preset-form" onSubmit={savePreset}>
              <input
                type="text"
                className="input"
                maxLength={80}
                disabled={disabled}
                placeholder={t('mods.presets.namePlaceholder')}
                value={presetName}
                onChange={(event) => setPresetName(event.target.value)}
              />
              <button type="submit" className="button button-primary" disabled={disabled || !presetName.trim()}>
                {t('mods.presets.saveCurrent')}
              </button>
              <button type="button" className="button" disabled={disabled} onClick={importPreset}>
                {t('mods.presets.import')}
              </button>
            </form>

            {state.presets.length === 0 ? (
              <p className="mods-hint">{t('mods.presets.empty')}</p>
            ) : (
              <div className="mods-preset-list">
                {state.presets.map((preset) => {
                  const active = state.activePresetId === preset.id;
                  const count = Object.values(preset.enabled).filter(Boolean).length;
                  return (
                    <div key={preset.id} className={active ? 'mods-preset-item mods-preset-active' : 'mods-preset-item'}>
                      <div className="mods-preset-meta">
                        <div className="mods-preset-name">
                          {preset.name}
                          {active && <span className="mods-badge mods-badge-data">{t('mods.presets.activeTag')}</span>}
                        </div>
                        <div className="mods-preset-sub">
                          {t('mods.presets.summary', { count, total: preset.order.length })}
                        </div>
                      </div>
                      <div className="copy-list-actions">
                        <button
                          type="button"
                          className="button button-primary"
                          disabled={disabled}
                          onClick={() => runAction(
                            ipcInvoke('mods:applyPreset', { copyId: copy.id, presetId: preset.id }),
                            t('mods.presets.applied', { name: preset.name }),
                          )}
                        >
                          {t('mods.presets.apply')}
                        </button>
                        <button
                          type="button"
                          className="button"
                          disabled={disabled}
                          onClick={() => runAction(
                            ipcInvoke('mods:savePreset', { copyId: copy.id, name: preset.name, overwriteId: preset.id }),
                            t('mods.presets.updated', { name: preset.name }),
                          )}
                        >
                          {t('mods.presets.overwrite')}
                        </button>
                        <button type="button" className="button" disabled={busy} onClick={() => exportPreset(preset.id)}>
                          {t('mods.presets.export')}
                        </button>
                        <button
                          type="button"
                          className="button"
                          disabled={disabled}
                          onClick={() => runAction(ipcInvoke('mods:deletePreset', { copyId: copy.id, presetId: preset.id }))}
                        >
                          {t('mods.presets.delete')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="mods-section">
            <h3 className="mods-subheading">{t('mods.repo.heading')}</h3>
            <p className="mods-hint">{t('mods.repo.description')}</p>
            <Row
              label={t('mods.repo.pathLabel')}
              hint={state.isCustomModsDir ? t('mods.repo.customNote') : t('mods.repo.defaultNote')}
            >
              <code className="mods-path">{state.modsDir}</code>
            </Row>
            <div className="copy-list-actions" style={{ marginTop: 12 }}>
              <button type="button" className="button" onClick={() => ipcInvoke('mods:openFolder').catch(onError)}>
                {t('mods.openFolder')}
              </button>
              <button type="button" className="button" disabled={disabled} onClick={pickCustomFolder}>
                {t('mods.repo.changeFolder')}
              </button>
              {state.isCustomModsDir && (
                <button type="button" className="button" disabled={disabled} onClick={resetFolder}>
                  {t('mods.repo.resetDefault')}
                </button>
              )}
            </div>
          </section>
        </>
      )}
    </Sheet>
  );
}

interface ModCardProps {
  readonly mod: ModListItem;
  readonly index: number;
  readonly total: number;
  readonly enabled: boolean;
  readonly expanded: boolean;
  readonly disabled: boolean;
  readonly canDrag: boolean;
  readonly language: string;
  readonly issues: readonly ModIssueView[];
  readonly onToggle: (next: boolean) => void;
  readonly onMove: (delta: -1 | 1) => void;
  readonly onToggleExpand: () => void;
  readonly onDragStart: () => void;
  readonly onDrop: (event: DragEvent<HTMLDivElement>) => void;
}

function ModCard({
  mod,
  index,
  total,
  enabled,
  expanded,
  disabled,
  canDrag,
  language,
  issues,
  onToggle,
  onMove,
  onToggleExpand,
  onDragStart,
  onDrop,
}: ModCardProps) {
  const { t } = useTranslation();
  const displayName = localized(mod.name, language) || mod.id;
  const description = localized(mod.description, language);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warnCount = issues.filter((i) => i.severity === 'warning').length;

  return (
    <div
      className={`mods-card${enabled ? ' mods-card-enabled' : ''}`}
      draggable={canDrag}
      onDragStart={onDragStart}
      onDragOver={(event) => { if (canDrag) event.preventDefault(); }}
      onDrop={onDrop}
    >
      <div className="mods-card-row">
        <span className="mods-order-num" title={t('mods.loadOrderHint')}>#{index + 1}</span>
        <input
          type="checkbox"
          className="mods-checkbox"
          checked={enabled}
          disabled={disabled}
          aria-label={displayName}
          onChange={(event) => onToggle(event.target.checked)}
        />
        <div className="mods-card-main" onClick={onToggleExpand}>
          <div className="mods-card-title">
            <span className="mods-name">{displayName}</span>
            <span className="mods-version">v{mod.version}</span>
            <span className="mods-author">· {mod.author}</span>
            <div className="mods-badges">
              {mod.badges.map((badge) => (
                <span key={badge} className={`mods-badge mods-badge-${badge}`}>
                  {t(`mods.badges.${badge}`)}
                </span>
              ))}
              {errorCount > 0 && <span className="mods-badge mods-badge-error">{t('mods.errorCount', { count: errorCount })}</span>}
              {warnCount > 0 && <span className="mods-badge mods-badge-warn">{t('mods.warnCount', { count: warnCount })}</span>}
            </div>
          </div>
          {description && <div className="mods-card-desc">{description}</div>}
        </div>
        <div className="mods-card-actions">
          <button
            type="button"
            className="button mods-move-btn"
            disabled={disabled || index <= 0}
            title={t('mods.moveUp')}
            onClick={() => onMove(-1)}
          >
            ↑
          </button>
          <button
            type="button"
            className="button mods-move-btn"
            disabled={disabled || index < 0 || index >= total - 1}
            title={t('mods.moveDown')}
            onClick={() => onMove(1)}
          >
            ↓
          </button>
          <button type="button" className="button" onClick={onToggleExpand}>
            {expanded ? t('mods.hideDetails') : t('mods.showDetails')}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mods-card-details">
          <div className="mods-detail-grid">
            <div><span>ID:</span> <code>{mod.id}</code></div>
            <div><span>API:</span> <code>{mod.apiVersion}</code></div>
            <div><span>{t('mods.details.folder')}:</span> <code>{mod.folderName}</code></div>
            {mod.gameVersions.length > 0 && (
              <div><span>{t('mods.details.gameVersions')}:</span> <code>{mod.gameVersions.join(', ')}</code></div>
            )}
            {mod.requires.length > 0 && (
              <div><span>{t('mods.details.requires')}:</span> <code>{mod.requires.join(', ')}</code></div>
            )}
            {mod.conflicts.length > 0 && (
              <div><span>{t('mods.details.conflicts')}:</span> <code>{mod.conflicts.join(', ')}</code></div>
            )}
          </div>
          <div className="mods-detail-summary">
            {mod.serverTuningFiles.length > 0 && (
              <span>{t('mods.details.tuning', { count: mod.serverTuningFiles.length })}</span>
            )}
            {mod.hasServerScript && <span>{t('mods.details.serverScript')}</span>}
            {mod.packOperations.length > 0 && (
              <span>{t('mods.details.packOps', { count: mod.packOperations.length })}</span>
            )}
            {mod.hasClientAddon && (
              <span>{t('mods.details.addon', { count: mod.addonFileCount })}</span>
            )}
            {mod.guiPatchCount > 0 && (
              <span>{t('mods.details.guiPatches', { count: mod.guiPatchCount })}</span>
            )}
            {mod.exePatchCount > 0 && (
              <span>{t('mods.details.exePatches', { count: mod.exePatchCount })}</span>
            )}
            {mod.clientFileCount > 0 && (
              <span>{t('mods.details.companionFiles', { count: mod.clientFileCount })}</span>
            )}
            {mod.hasConfigBlkPatch && <span>{t('mods.details.configBlk')}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
