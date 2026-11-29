import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { IpcOutput } from '@shared/ipc/contract.ts';
import { Row } from '../../components/Row.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ipcInvoke } from '../../ipc.ts';

export function LaunchSettings({ onError }: { readonly onError: (error: unknown) => void }) {
  const { t } = useTranslation();
  const [lab, setLab] = useState<IpcOutput<'launch:getLabInfo'>>(null);
  useEffect(() => {
    let mounted = true;
    ipcInvoke('launch:getLabInfo').then((info) => {
      if (mounted) setLab(info);
    }).catch(onError);
    return () => { mounted = false; };
  }, [onError]);

  return (
    <Sheet title={t('settings.sections.launch')}>
      <Row label={t('settings.launch.port')} hint={t('settings.launch.portHint')}>
        {lab?.port ?? '—'}
      </Row>
      <Row label={t('settings.launch.exit')} hint={t('settings.launch.exitHint')}>
        {t('settings.launch.automatic')}
      </Row>
    </Sheet>
  );
}
