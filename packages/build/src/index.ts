/**
 * The build pipeline for the game copy: point the client at the local
 * service and patch the executable. Used by the development command line (cli.ts) and,
 * later, by the launcher at every launch.
 */
export { NETWORK_CONFIG_PATH, rebuildCharPack, type CharPackResult } from './char-pack.ts';
export { patchExecutable, type ExecutableResult } from './executable.ts';
export { assertWritableCopy, GAME_FILES } from './game-copy.ts';
export { hostPort, localEndpoint, localUrl, type LocalEndpoint } from './network/local-endpoint.ts';
export { redirectNetworkConfig, type AddressChange, type NetworkRedirectReport } from './network/redirect-network-config.ts';
