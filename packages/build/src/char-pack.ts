/** Rebuild char.vromfs.bin with config/network.blk pointed at the local service. */
import type { LocalEndpoint } from './network/local-endpoint.ts';
import { redirectNetworkConfig, type NetworkRedirectReport } from './network/redirect-network-config.ts';
import { editPackBlk } from './pack-edit.ts';

export const NETWORK_CONFIG_PATH = 'config/network.blk';

export interface CharPackResult {
  readonly pack: Uint8Array;
  readonly network: NetworkRedirectReport;
}

export function rebuildCharPack(stockPack: Uint8Array, endpoint: LocalEndpoint): CharPackResult {
  const { pack, report } = editPackBlk(stockPack, NETWORK_CONFIG_PATH, (root) => redirectNetworkConfig(root, endpoint));
  return { pack, network: report };
}
