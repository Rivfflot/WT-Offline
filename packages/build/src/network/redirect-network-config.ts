/**
 * Point config/network.blk at the local service.
 *
 * The environment names stay as they are: the stock scripts branch on the environment name
 * (for example on whether it contains "production"), so renaming it would change client
 * behaviour. Instead:
 * - every server address in the file is rewritten to the local service (address-rewrite.ts);
 * - every environment block (a block with `charServer` entries) gets certificate checking
 *   turned off and its login component settings pointed at the local service.
 */
import { ensureBlock, findParam, setParam, type BlkBlock } from '@wto/blk';
import { redirectAddresses, type AddressChange } from './address-rewrite.ts';
import type { LocalEndpoint } from './local-endpoint.ts';
import { loginOverrides } from './login-overrides.ts';

export interface NetworkRedirectReport {
  readonly environments: readonly string[];
  readonly addresses: readonly AddressChange[];
}

export function redirectNetworkConfig(root: BlkBlock, endpoint: LocalEndpoint): NetworkRedirectReport {
  const addresses = redirectAddresses(root, endpoint);
  const environments = root.blocks.filter((block) => findParam(block, 'charServer'));
  for (const environment of environments) configureEnvironment(environment, endpoint);
  return { environments: environments.map((block) => block.name), addresses };
}

function configureEnvironment(environment: BlkBlock, endpoint: LocalEndpoint): void {
  setParam(environment, 'enableSslCertCheck', { type: 'bool', value: false });
  // Open the local web store directly without SSO redirection to login.gaijin.net.
  setParam(environment, 'webstoreURL', { type: 'string', value: `http://${endpoint.host}:${endpoint.port}/store` });
  const login = ensureBlock(environment, 'yuplay');
  for (const [key, value] of loginOverrides(endpoint)) setParam(login, key, { type: 'string', value });
}
