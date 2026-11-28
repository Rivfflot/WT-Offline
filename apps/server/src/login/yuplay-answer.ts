/**
 * Answers in the login component's format: a JSON object whose "status" string decides the
 * result. Status names are the ones the component maps to its YU2_* codes (DagorEngine
 * prog/1stPartyLibs/yuplay2auth/session/yu_sessionHttp.cpp, checkJsonAnswer).
 */
import type { ServiceResponse } from '../transport/exchange.ts';

export type YuplayStatus = 'OK' | 'ERROR' | 'LOGINERROR' | 'NOMONEY' | 'ALREADY' | 'NOTFOUND' | 'BADPAYMENT';

export function yuplayAnswer(status: YuplayStatus, fields: Readonly<Record<string, unknown>> = {}, summary?: string): ServiceResponse {
  const body = JSON.stringify({ status, ...fields });
  return {
    status: 200,
    headers: { 'content-type': 'application/json' },
    body,
    logNotes: { summary: summary ?? status, responseText: body },
  };
}
