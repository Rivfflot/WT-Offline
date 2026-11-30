import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { IpcOutput } from '@shared/ipc/contract.ts';
import { parseLaunchArguments } from '@shared/launch-arguments.ts';
import { ORDINARY_LAUNCH_ENABLED } from '@shared/schemas/launch.ts';
import { LAUNCH_ARGUMENTS_LIMIT, type Settings, type SettingsPatch } from '@shared/schemas/settings.ts';
import { Row } from '../../components/Row.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ipcInvoke } from '../../ipc.ts';

interface LaunchSettingsProps {
  readonly settings: Settings;
  readonly development: boolean;
  readonly onError: (error: unknown) => void;
}

export function LaunchSettings({ settings, development, onError }: LaunchSettingsProps) {
  const { t } = useTranslation();
  const [lab, setLab] = useState<IpcOutput<'launch:getLabInfo'>>(null);
  const useLab = development && settings.developerMode;
  useEffect(() => {
    if (!useLab) return;
    let mounted = true;
    ipcInvoke('launch:getLabInfo').then((info) => {
      if (mounted) setLab(info);
    }).catch(onError);
    return () => { mounted = false; };
  }, [onError, useLab]);

  const update = (patch: SettingsPatch): void => { ipcInvoke('settings:update', patch).catch(onError); };
  const title = t('settings.sections.launch');
  if (useLab) {
    return (
      <Sheet title={title}>
        <Row label={t('settings.launch.port')} hint={t('settings.launch.portHint')}>{lab?.port ?? '—'}</Row>
        <Row label={t('settings.launch.exit')} hint={t('settings.launch.exitHint')}>{t('settings.launch.automatic')}</Row>
      </Sheet>
    );
  }
  if (!ORDINARY_LAUNCH_ENABLED) {
    return <Sheet title={title}><p className="lead">{t('errors.launch_disabled')}</p></Sheet>;
  }

  return (
    <Sheet title={title}>
      <Row label={t('settings.launch.port')}>
        <select
          className="select"
          aria-label={t('settings.launch.portMode')}
          value={settings.launchPortMode}
          onChange={(event) => update({ launchPortMode: event.currentTarget.value === 'fixed' ? 'fixed' : 'auto' })}
        >
          <option value="auto">{t('settings.launch.autoPort')}</option>
          <option value="fixed">{t('settings.launch.fixedPort')}</option>
        </select>
        <input
          className="select"
          aria-label={t('settings.launch.port')}
          type="number"
          min={1}
          max={65535}
          required
          disabled={settings.launchPortMode === 'auto'}
          defaultValue={settings.launchPort}
          key={settings.launchPort}
          onBlur={(event) => {
            const input = event.currentTarget;
            if (!input.reportValidity()) return;
            if (settings.launchPort !== input.valueAsNumber) update({ launchPort: input.valueAsNumber });
          }}
        />
      </Row>
      <Row label={t('settings.launch.exit')}>
        <label className="check check-inline">
          <input
            type="checkbox"
            checked={settings.closeServerOnGameExit}
            onChange={(event) => update({ closeServerOnGameExit: event.currentTarget.checked })}
          />
          {t('settings.launch.automatic')}
        </label>
      </Row>
      <Row label={t('settings.launch.arguments')} hint={t('settings.launch.argumentsHint')}>
        <input
          className="select"
          aria-label={t('settings.launch.arguments')}
          placeholder="-windowed"
          maxLength={LAUNCH_ARGUMENTS_LIMIT}
          defaultValue={settings.launchArguments}
          key={settings.launchArguments}
          onChange={(event) => event.currentTarget.setCustomValidity('')}
          onBlur={(event) => {
            const input = event.currentTarget;
            if (!parseLaunchArguments(input.value)) {
              input.setCustomValidity(t('settings.launch.argumentsInvalid'));
              input.reportValidity();
              return;
            }
            if (input.value !== settings.launchArguments) update({ launchArguments: input.value });
          }}
        />
      </Row>
    </Sheet>
  );
}
