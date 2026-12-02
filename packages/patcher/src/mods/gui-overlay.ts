/**
 * Apply mod GUI script patches (`client/gui-patches/<name>/patch.jsonc`) on top of an already
 * core-patched gui.vromfs.bin archive. Failures are collected per mod rather than breaking core
 * offline GUI patches.
 */
import { join } from 'node:path';
import { chooseVariant, PatchError, type PatchFailure } from '@wto/exepatch';
import type { DiscoveredMod } from '@wto/mods';
import { getFile, putFile, readArchive, writeArchive, type Archive } from '@wto/vromfs';
import { loadGuiPatches, type GuiScriptVariant } from '../gui-patch-definition.ts';
import type { LocalEndpoint } from '../network/local-endpoint.ts';

const ENDPOINT_PLACEHOLDER = '{{LOCAL_ENDPOINT}}';

export interface ModGuiPatchResult {
  readonly pack: Uint8Array;
  readonly applied: readonly { readonly modId: string; readonly patchId: string }[];
  readonly failures: readonly (PatchFailure & { readonly modId: string })[];
}

class ModGuiPatchMismatch extends PatchError {
  override name = 'ModGuiPatchMismatch';
}

export function applyModGuiPatches(
  baseGuiPack: Uint8Array,
  endpoint: LocalEndpoint,
  mods: readonly DiscoveredMod[],
): ModGuiPatchResult {
  const modsWithGui = mods.filter((mod) => mod.content.guiPatchDirs.length > 0);
  if (modsWithGui.length === 0) {
    return { pack: baseGuiPack, applied: [], failures: [] };
  }

  const archive = readArchive(baseGuiPack);
  const hostPortText = `${endpoint.host}:${endpoint.port}`;
  const applied: { readonly modId: string; readonly patchId: string }[] = [];
  const failures: (PatchFailure & { readonly modId: string })[] = [];

  for (const mod of modsWithGui) {
    const patchesRoot = join(mod.rootDir, 'client', 'gui-patches');
    let patches;
    try {
      patches = loadGuiPatches(patchesRoot);
    } catch (error) {
      failures.push({
        modId: mod.manifest.id,
        patchId: `${mod.manifest.id}:gui-patches`,
        features: [],
        reason: error instanceof Error ? error.message : String(error),
      });
      continue;
    }

    for (const patch of patches) {
      try {
        const chosen = chooseVariant(patch.variants, (variant) => patchedScript(archive, variant, hostPortText));
        putFile(archive, chosen.variant.file, Buffer.from(chosen.value, 'utf8'));
        applied.push({ modId: mod.manifest.id, patchId: patch.id });
      } catch (error) {
        if (!(error instanceof PatchError)) throw error;
        failures.push({
          modId: mod.manifest.id,
          patchId: patch.id,
          features: patch.features,
          reason: error.message,
        });
      }
    }
  }

  return { pack: writeArchive(archive), applied, failures };
}

function patchedScript(archive: Archive, variant: GuiScriptVariant, hostPortText: string): string {
  if (!archive.files.has(variant.file)) throw new ModGuiPatchMismatch(`the data pack has no script ${variant.file}`);
  let current = Buffer.from(getFile(archive, variant.file)).toString('utf8');
  const newline = current.includes('\r\n') ? '\r\n' : '\n';
  for (const [index, edit] of variant.edits.entries()) {
    const replace = edit.replace.replaceAll('\n', newline).replaceAll(ENDPOINT_PLACEHOLDER, hostPortText);
    current = replaceUnique(current, edit.find, replace, `edit ${index + 1} in ${variant.file}`);
  }
  return current;
}

function replaceUnique(text: string, find: string, replace: string, label: string): string {
  const { normalized, original } = withoutCarriageReturns(text);
  const first = normalized.indexOf(find);
  if (first === -1) throw new ModGuiPatchMismatch(`${label}: target text not found`);
  if (normalized.indexOf(find, first + find.length) !== -1) {
    throw new ModGuiPatchMismatch(`${label}: target text appears more than once`);
  }
  return text.slice(0, original[first]!) + replace + text.slice(original[first + find.length]!);
}

function withoutCarriageReturns(text: string): { readonly normalized: string; readonly original: readonly number[] } {
  const kept: string[] = [];
  const original: number[] = [];
  let index = 0;
  while (index < text.length) {
    original.push(index);
    if (text[index] === '\r' && text[index + 1] === '\n') {
      kept.push('\n');
      index += 2;
    } else {
      kept.push(text[index]!);
      index += 1;
    }
  }
  original.push(text.length);
  return { normalized: kept.join(''), original };
}
