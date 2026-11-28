import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { FolderSize, GameFolderInspection, InstallMethod, TargetFolderInspection } from '@shared/schemas/install.ts';
import { FolderField } from '../../components/FolderField.tsx';
import { Notice } from '../../components/Notice.tsx';
import { formatBytes } from '../../format.ts';
import { ipcInvoke } from '../../ipc.ts';

/** Room the copy needs beyond the game itself; the main process checks the same margin. */
const SPARE_BYTES = 1024 ** 3;

export interface MethodChoice {
  readonly method: InstallMethod;
  readonly target: TargetFolderInspection | null;
  readonly steamConfirmed: boolean;
}

interface MethodStepProps {
  readonly source: GameFolderInspection;
  /** Size of the installation; null while it is being measured. */
  readonly sourceSize: FolderSize | null;
  readonly choice: MethodChoice;
  readonly onChoice: (choice: MethodChoice) => void;
  readonly onError: (error: unknown) => void;
}

/** Step 2: copy the game into a new folder, or install into the chosen folder itself. */
export function MethodStep({ source, sourceSize, choice, onChoice, onError }: MethodStepProps) {
  const { t } = useTranslation();
  const choose = (method: InstallMethod): void => onChoice({ method, target: choice.target, steamConfirmed: false });
  const inspectTarget = (path: string): void => {
    onChoice({ ...choice, target: null, steamConfirmed: false });
    ipcInvoke('install:inspectTargetFolder', { path, stockPath: source.path })
      .then((target) => onChoice({ method: 'copy', target, steamConfirmed: false }))
      .catch(onError);
  };
  const steamWarning = steamLibraryInvolved(source, choice)
    ? <SteamWarning confirmed={choice.steamConfirmed} onConfirmed={(steamConfirmed) => onChoice({ ...choice, steamConfirmed })} />
    : null;
  return (
    <>
      <Choice
        selected={choice.method === 'copy'}
        title={t('method.copy')}
        body={t('method.copyBody', { size: sourceSize ? formatBytes(sourceSize.bytes) : t('method.measuring') })}
        onSelect={() => choose('copy')}
      >
        <FolderField path={choice.target?.path ?? null} dialogTitle={t('method.targetTitle')} onChosen={inspectTarget} onError={onError} />
        {choice.target && <TargetVerdict target={choice.target} sourceSize={sourceSize} />}
        {steamWarning}
      </Choice>
      <Choice
        selected={choice.method === 'in-place'}
        title={t('method.inPlace')}
        body={t('method.inPlaceBody')}
        onSelect={() => choose('in-place')}
      >
        {steamWarning}
      </Choice>
    </>
  );
}

interface ChoiceProps {
  readonly selected: boolean;
  readonly title: string;
  readonly body: string;
  readonly onSelect: () => void;
  /** Shown under the description while the choice is selected. */
  readonly children: ReactNode;
}

function Choice({ selected, title, body, onSelect, children }: ChoiceProps) {
  return (
    <div className={selected ? 'choice choice-selected' : 'choice'} onClick={selected ? undefined : onSelect}>
      <input type="radio" name="method" checked={selected} onChange={onSelect} aria-label={title} />
      <span className="choice-title">{title}</span>
      <div className="choice-body">{body}</div>
      {selected && <div className="choice-detail">{children}</div>}
    </div>
  );
}

function TargetVerdict({ target, sourceSize }: { readonly target: TargetFolderInspection; readonly sourceSize: FolderSize | null }) {
  const { t } = useTranslation();
  if (target.problem) return <Notice tone="error">{t(`method.problem.${target.problem}`)}</Notice>;
  if (target.freeBytes !== null && sourceSize && target.freeBytes < sourceSize.bytes + SPARE_BYTES) {
    return <Notice tone="error">{t('method.noRoom', { needed: formatBytes(sourceSize.bytes + SPARE_BYTES), free: formatBytes(target.freeBytes) })}</Notice>;
  }
  return target.freeBytes === null ? null : <Notice tone="info">{t('method.room', { free: formatBytes(target.freeBytes) })}</Notice>;
}

function SteamWarning({ confirmed, onConfirmed }: { readonly confirmed: boolean; readonly onConfirmed: (confirmed: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <Notice tone="warning">
      <p>{t('steam.title')}</p>
      <ul>
        <li>{t('steam.risk1')}</li>
        <li>{t('steam.risk2')}</li>
        <li>{t('steam.risk3')}</li>
      </ul>
      <p>{t('steam.advice')}</p>
      <label className="check">
        <input type="checkbox" checked={confirmed} onChange={(event) => onConfirmed(event.target.checked)} />
        {t('steam.confirm')}
      </label>
    </Notice>
  );
}

function steamLibraryInvolved(source: GameFolderInspection, choice: MethodChoice): boolean {
  return choice.method === 'in-place' ? source.inSteamLibrary : (choice.target?.inSteamLibrary ?? false);
}

/** Whether the wizard may go past step 2. */
export function methodUsable(source: GameFolderInspection, sourceSize: FolderSize | null, choice: MethodChoice): boolean {
  if (steamLibraryInvolved(source, choice) && !choice.steamConfirmed) return false;
  if (choice.method === 'in-place') return true;
  const target = choice.target;
  if (!target || target.problem || !sourceSize) return false;
  return target.freeBytes === null || target.freeBytes >= sourceSize.bytes + SPARE_BYTES;
}
