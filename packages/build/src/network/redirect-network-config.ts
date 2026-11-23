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
import { ensureBlock, findParam, setParam, visitParams, type BlkBlock } from '@wto/blk';
import { rewriteAddress } from './address-rewrite.ts';
import type { LocalEndpoint } from './local-endpoint.ts';
import { loginOverrides } from './login-overrides.ts';

export interface AddressChange {
  readonly path: string;
  readonly before: string;
  readonly after: string;
}

export interface NetworkRedirectReport {
  readonly environments: readonly string[];
  readonly addresses: readonly AddressChange[];
}

export function redirectNetworkConfig(root: BlkBlock, endpoint: LocalEndpoint): NetworkRedirectReport {
  const addresses = rewriteAllAddresses(root, endpoint);
  const environments = root.blocks.filter((block) => findParam(block, 'charServer'));
  for (const environment of environments) configureEnvironment(environment, endpoint);
  return { environments: environments.map((block) => block.name), addresses };
}

function rewriteAllAddresses(root: BlkBlock, endpoint: LocalEndpoint): AddressChange[] {
  const changes: AddressChange[] = [];
  visitParams(root, (param, path) => {
    if (param.value.type !== 'string') return;
    const rewritten = rewriteAddress(param.value.value, endpoint);
    if (rewritten === null || rewritten === param.value.value) return;
    changes.push({ path: [...path, param.name].join('/'), before: param.value.value, after: rewritten });
    param.value = { type: 'string', value: rewritten };
  });
  return changes;
}

function configureEnvironment(environment: BlkBlock, endpoint: LocalEndpoint): void {
  setParam(environment, 'enableSslCertCheck', { type: 'bool', value: false });
  const login = ensureBlock(environment, 'yuplay');
  for (const [key, value] of loginOverrides(endpoint)) setParam(login, key, { type: 'string', value });
}
