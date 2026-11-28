/**
 * The patcher: builds the game copy by pointing the client at the local server
 * and patching the executable. Used by the development script scripts/build-game-copy.ts and by
 * the launcher. The patch definitions, the network hook library and the store pack ids are given
 * by the caller.
 */
export {
  buildGameCopy,
  readStockGameFiles,
  type GameCopyBuild,
  type GameCopyFile,
  type GameCopyInputs,
  type StockGameFiles,
} from './build-game-copy.ts';
export { NETWORK_CONFIG_PATH, rebuildCharPack, type CharPackResult } from './char-pack.ts';
export { copyPlayerDecalCache, playerDecalCacheProblem } from './decals/player-decal-cache.ts';
export { blockingFailures, ESSENTIAL_FEATURES } from './essential-features.ts';
export { patchExecutable, type ExecutableResult } from './executable.ts';
export { assertWritableCopy, GAME_FILES, isInSteamLibrary, type WritableCopyOptions } from './game-copy.ts';
export { executableVersion, verifiedGameVersions } from './game-version.ts';
export { rebuildGuiPack, type GuiPackResult } from './gui-pack.ts';
export { loadGuiPatches, type GuiScriptEdit, type GuiScriptPatch } from './gui-patch-definition.ts';
export { ENGINE_SETTINGS_PATH, EXTRA_STORE_BUNDLE_GUID_MAP, EXTRA_STORE_BUNDLE_GUIDS, rebuildMainPack, type MainPackResult } from './main-pack.ts';
export { redirectAddresses, type AddressChange } from './network/address-rewrite.ts';
export { hostPort, localEndpoint, localUrl, type LocalEndpoint } from './network/local-endpoint.ts';
export { NETWORK_HOOK_LIBRARY, networkHookSettings } from './network/network-hook.ts';
export { redirectNetworkConfig, type NetworkRedirectReport } from './network/redirect-network-config.ts';
export { patchFeatures, type PatchFeature } from './patch-features.ts';
export { offlinePackBundleGuids } from './store/offline-bundles.ts';
export { writeGameCopy } from './write-game-copy.ts';
