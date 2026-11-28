/**
 * Mask secrets in a login-component form before it is written to the traffic log. A player
 * may type a real Gaijin password into the login window; it must never reach the disk.
 */

/** Form fields of the login component's requests that carry secrets (yuplay2auth session/yu_sessionLogin.cpp). */
const SECRET_FIELD = /pass|token|code|secret|sign|jwt|ticket/i;

export function redactLoginForm(body: Buffer): string {
  const form = new URLSearchParams(body.toString('utf8'));
  for (const name of [...form.keys()]) {
    if (SECRET_FIELD.test(name)) form.set(name, '***');
  }
  return form.toString();
}
