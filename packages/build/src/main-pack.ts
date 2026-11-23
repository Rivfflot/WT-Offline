/**
 * Rebuild aces.vromfs.bin with the engine settings' server addresses pointed at the local
 * service.
 *
 * config/settings.blk, block `network`: publicConfigsUrl and publicConfigsUrls are where the
 * engine's public-configs module downloads files at startup, including a signed network.blk
 * that would replace the one in char.vromfs.bin (DagorEngine prog/gameLibs/publicConfigs/
 * publicConfigs.cpp, init). On a machine with internet access the download would succeed and
 * point the game back at Gaijin's servers. Redirected, the request reaches the local service;
 * it has no such file, so the game keeps the network.blk of char.vromfs.bin.
 *
 * Only the `network` block is touched: the rest of settings.blk is engine configuration, not
 * server addresses.
 */
import { findBlock } from '@wto/blk';
import { redirectAddresses, type AddressChange } from './network/address-rewrite.ts';
import type { LocalEndpoint } from './network/local-endpoint.ts';
import { editPackBlk } from './pack-edit.ts';

export const ENGINE_SETTINGS_PATH = 'config/settings.blk';
const NETWORK_BLOCK = 'network';

export interface MainPackResult {
  readonly pack: Uint8Array;
  readonly addresses: readonly AddressChange[];
}

export function rebuildMainPack(stockPack: Uint8Array, endpoint: LocalEndpoint): MainPackResult {
  const { pack, report } = editPackBlk(stockPack, ENGINE_SETTINGS_PATH, (root) => {
    const network = findBlock(root, NETWORK_BLOCK);
    if (!network) throw new Error(`${ENGINE_SETTINGS_PATH} has no "${NETWORK_BLOCK}" block; this game build differs from the verified ones`);
    return redirectAddresses(network, endpoint, [NETWORK_BLOCK]);
  });
  return { pack, addresses: report };
}
