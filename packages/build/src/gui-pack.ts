/**
 * Rebuild gui.vromfs.bin so local loopback URLs open directly in the player's browser
 * instead of routing through Gaijin's external SSO login endpoint.
 *
 * Why a client pack edit is required:
 * scripts/inventory/inventoryclient.nut getMarketplaceBaseUrl() prepends `auto_login` to
 * marketplaceURL. In scripts/onlineshop/url.nut, `auto_login` invokes native SsoLoggedUrlAction
 * (yu_sessionProc.cpp:951), which constructs a hardcoded `https://login.gaijin.net/sso/LoginByStoken`
 * URL (no option override in YuSession::setOptionStringSync) and hands it to shell_launch().
 * Because the external OS browser does not load wto_ws.dll, it connects to the real
 * login.gaijin.net; and returning an error from getShortToken falls back to a base64-encoded
 * notAuthUrl that shell_launch() cannot open. Skipping `auto_login` when the target URL is the
 * local service endpoint lets every local web UI (/store, /trade.gaijin.net) open directly.
 */
import { getFile, putFile, readArchive, writeArchive } from '@wto/vromfs';
import type { LocalEndpoint } from './network/local-endpoint.ts';

export const URL_SCRIPT_PATH = 'scripts/onlineshop/url.nut';

const STOCK_AUTO_LOGIN_LINE = '  let shouldLogin = isInArray(URL_TAG_AUTO_LOGIN, urlTags)';

export function rebuildGuiPack(stockPack: Uint8Array, endpoint: LocalEndpoint): Uint8Array {
  const archive = readArchive(stockPack);
  const source = Buffer.from(getFile(archive, URL_SCRIPT_PATH)).toString('utf8');
  if (!source.includes(STOCK_AUTO_LOGIN_LINE)) {
    throw new Error(`${URL_SCRIPT_PATH} does not contain the expected auto_login check; this game build differs from the verified ones`);
  }
  const localPrefix = `://${endpoint.host}:${endpoint.port}`;
  const replacement = `${STOCK_AUTO_LOGIN_LINE} && url.indexof("${localPrefix}") == null`;
  const updated = source.replace(STOCK_AUTO_LOGIN_LINE, replacement);
  putFile(archive, URL_SCRIPT_PATH, Buffer.from(updated, 'utf8'));
  return writeArchive(archive);
}
