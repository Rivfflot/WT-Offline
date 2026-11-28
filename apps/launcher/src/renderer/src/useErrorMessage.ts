import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppIpcError } from './ipc.ts';

/** Turns a failed call into the translated message of its error code. */
export function useErrorMessage(): { message: string | null; report: (error: unknown) => void; clear: () => void } {
  const { t } = useTranslation();
  const [message, setMessage] = useState<string | null>(null);

  const report = useCallback(
    (error: unknown) => {
      console.error(error);
      setMessage(error instanceof AppIpcError ? t(`errors.${error.code}`, error.params) : t('errors.unknown'));
    },
    [t],
  );
  const clear = useCallback(() => setMessage(null), []);

  return { message, report, clear };
}
