import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SaveAvatarChoices } from '@shared/schemas/saves.ts';
import { Row } from '../../components/Row.tsx';
import { ipcInvoke } from '../../ipc.ts';

interface SaveAvatarFieldProps {
  readonly copyId: string;
  readonly avatar: string;
  readonly disabled: boolean;
  readonly onError: (error: unknown) => void;
}

export function SaveAvatarField({ copyId, avatar, disabled, onError }: SaveAvatarFieldProps) {
  const { t, i18n } = useTranslation();
  const [choices, setChoices] = useState<SaveAvatarChoices | null>(null);
  const [selected, setSelected] = useState(avatar);
  const [preview, setPreview] = useState<{ id: string; data: string } | null>(null);
  const canPreview = choices?.some(({ id }) => id === selected) ?? false;

  useEffect(() => {
    setSelected(avatar);
  }, [avatar]);

  useEffect(() => {
    let mounted = true;
    ipcInvoke('saves:avatars', { copyId })
      .then((value) => { if (mounted) setChoices(value); })
      .catch((error: unknown) => {
        if (mounted) {
          setChoices([]);
          onError(error);
        }
      });
    return () => { mounted = false; };
  }, [copyId, onError]);

  useEffect(() => {
    if (!canPreview) return;
    let mounted = true;
    ipcInvoke('saves:avatarPreview', { copyId, avatar: selected })
      .then((data) => { if (mounted) setPreview(data ? { id: selected, data } : null); })
      .catch((error: unknown) => { if (mounted) onError(error); });
    return () => { mounted = false; };
  }, [canPreview, copyId, selected, onError]);

  const label = t('saves.avatar');
  const language = i18n.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  return (
    <Row label={label}>
      {choices === null
        ? <span>{t('saves.loading')}</span>
        : choices.length === 0
          ? <span>{t('saves.avatarUnavailable')}</span>
          : (
            <div className="copy-list-actions">
              {canPreview && preview?.id === selected && (
                <img src={`data:image/avif;base64,${preview.data}`} width={48} height={48} alt="" />
              )}
              <select className="select" aria-label={label} name="avatar" value={selected} disabled={disabled}
                onChange={(event) => setSelected(event.currentTarget.value)}>
                {!canPreview && <option value={selected} disabled>{t('saves.avatarUnavailable')}</option>}
                {choices.map(({ id, name }) => <option key={id} value={id}>{name[language]}</option>)}
              </select>
            </div>
          )}
    </Row>
  );
}
