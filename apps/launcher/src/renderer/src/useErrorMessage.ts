import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppIpcError } from './ipc.ts';

export interface ActiveError {
  readonly id: number;
  readonly message: string;
}

/** Turns a failed call into the translated message of its error code. */
export function useErrorMessage(): {
  message: string | null;
  error: ActiveError | null;
  report: (error: unknown) => void;
  clear: () => void;
} {
  const { t } = useTranslation();
  const [error, setError] = useState<ActiveError | null>(null);

  const report = useCallback(
    (failure: unknown) => {
      console.error(failure);
      const message = failure instanceof AppIpcError ? t(`errors.${failure.code}`, failure.params) : t('errors.unknown');
      setError((previous) => ({ id: (previous?.id ?? 0) + 1, message }));
    },
    [t],
  );
  const clear = useCallback(() => setError(null), []);

  return { message: error?.message ?? null, error, report, clear };
}
