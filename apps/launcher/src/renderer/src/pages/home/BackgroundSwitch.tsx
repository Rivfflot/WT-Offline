import { useTranslation } from 'react-i18next';
import type { BackgroundPicture } from '@shared/schemas/background.ts';
import { ipcInvoke } from '../../ipc.ts';
import { backgroundLabel } from '../../shell/background-label.ts';
import { neighbourPicture } from '../../shell/useBackgrounds.ts';

interface BackgroundSwitchProps {
  readonly pictures: readonly BackgroundPicture[];
  readonly shown: BackgroundPicture | null;
  readonly onError: (error: unknown) => void;
}

/** The picture's name and previous / next, at the top right of the home page; a choice is kept in the settings. */
export function BackgroundSwitch({ pictures, shown, onError }: BackgroundSwitchProps) {
  const { t } = useTranslation();
  if (!shown || pictures.length === 0) return null;
  const step = (direction: number): void => {
    const next = neighbourPicture(pictures, shown, direction);
    if (next) ipcInvoke('settings:update', { background: next.key }).catch(onError);
  };
  return (
    <div className="background-switch">
      <span className="background-switch-label" data-ellipsis-tip={t('background.current', { name: backgroundLabel(t, shown) })}>
        {t('background.current', { name: backgroundLabel(t, shown) })}
      </span>
      <button type="button" title={t('background.previous')} onClick={() => step(-1)}>‹</button>
      <button type="button" title={t('background.next')} onClick={() => step(1)}>›</button>
    </div>
  );
}
