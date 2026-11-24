/**
 * Rebuild char.vromfs.bin: config/network.blk pointed at the local service, and the offline
 * version's features turned on in config/game_settings.blk.
 */
import { enableFeaturesForEveryone, GAME_SETTINGS_PATH, OFFLINE_FEATURES } from './features/offline-features.ts';
import type { LocalEndpoint } from './network/local-endpoint.ts';
import { redirectNetworkConfig, type NetworkRedirectReport } from './network/redirect-network-config.ts';
import { editPackBlks } from './pack-edit.ts';

export const NETWORK_CONFIG_PATH = 'config/network.blk';

export interface CharPackResult {
  readonly pack: Uint8Array;
  readonly network: NetworkRedirectReport;
  /** Features that are now on for every player. */
  readonly features: readonly string[];
}

export function rebuildCharPack(stockPack: Uint8Array, endpoint: LocalEndpoint): CharPackResult {
  let network: NetworkRedirectReport | undefined;
  let features: string[] = [];
  const pack = editPackBlks(stockPack, [
    { path: NETWORK_CONFIG_PATH, edit: (root) => { network = redirectNetworkConfig(root, endpoint); } },
    { path: GAME_SETTINGS_PATH, edit: (root) => { features = enableFeaturesForEveryone(root, OFFLINE_FEATURES); } },
  ]);
  return { pack, network: network!, features };
}
