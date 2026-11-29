/**
 * Resolve the native module definitions (native-definition.ts) against a stock executable.
 *
 * Modules are resolved in dependency order and their sites in definition order, so a site can be
 * searched inside a function located before it. Every site of a module must be located for the
 * module to be available; a module that is not, and every module requiring it, is listed with its
 * features the same way an unavailable patch is, and the library leaves that module off.
 *
 * The values handed to the library are, per site of an available module, `<site>` (its RVA) and
 * `<site>.<capture>` for each capture.
 */
import { chooseVariant, findSite, PatchError, type PatchFailure, type PeImage } from '@wto/exepatch';
import type { NativeModule } from './native-definition.ts';

export interface NativeResolution {
  /** Values by name, from the available modules only. */
  readonly values: ReadonlyMap<string, number>;
  /** Module name -> the variant used for each of its sites. */
  readonly available: ReadonlyMap<string, ReadonlyMap<string, string>>;
  /** Unavailable modules, with patchId `native/<module>`. */
  readonly failures: readonly PatchFailure[];
}

export function resolveNativeModules(image: PeImage, modules: readonly NativeModule[]): NativeResolution {
  const values = new Map<string, number>();
  const sites = new Map<string, number>();
  const available = new Map<string, ReadonlyMap<string, string>>();
  const failures: PatchFailure[] = [];

  for (const module of modules) {
    const missing = module.requires.filter((name) => !available.has(name));
    try {
      if (missing.length) throw new PatchError(`depends on unavailable native module(s): ${missing.join(', ')}`);
      const resolved = resolveModule(image, module, sites);
      for (const [name, value] of resolved.values) values.set(name, value);
      for (const [name, rva] of resolved.sites) sites.set(name, rva);
      available.set(module.module, resolved.variants);
    } catch (error) {
      if (!(error instanceof PatchError)) throw error;
      failures.push({ patchId: `native/${module.module}`, features: module.features, reason: error.message });
    }
  }
  return { values, available, failures };
}

interface ResolvedModule {
  readonly values: Map<string, number>;
  readonly sites: Map<string, number>;
  readonly variants: Map<string, string>;
}

/** Every site of `module`, or a PatchError naming the first one that cannot be located. */
function resolveModule(image: PeImage, module: NativeModule, located: ReadonlyMap<string, number>): ResolvedModule {
  const result: ResolvedModule = { values: new Map(), sites: new Map(), variants: new Map() };
  for (const site of module.sites) {
    const context = { sites: new Map([...located, ...result.sites]) };
    let chosen;
    try {
      chosen = chooseVariant(site.variants, (variant) => findSite(image, variant.locate, context));
    } catch (error) {
      if (error instanceof PatchError) throw new PatchError(`site ${site.name}: ${error.message}`);
      throw error;
    }
    result.sites.set(site.name, chosen.value.rva);
    result.variants.set(site.name, chosen.variant.writtenFor);
    result.values.set(site.name, chosen.value.rva);
    for (const [capture, value] of chosen.value.captures) result.values.set(`${site.name}.${capture}`, value);
  }
  return result;
}
