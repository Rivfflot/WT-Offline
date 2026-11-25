/**
 * Rebuild gui.vromfs.bin by applying declarative script modification records from `gui-patches/`
 *.
 *
 * Just like `exe-patches/`, every GUI script modification lives in its own folder under
 * `gui-patches/` with a `patch.json` documenting the requirement, why the local service cannot
 * handle it alone, lighter options ruled out, and the exact unique text to replace.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getFile, putFile, readArchive, writeArchive } from '@wto/vromfs';
import type { LocalEndpoint } from './network/local-endpoint.ts';

const DEFAULT_GUI_PATCHES_DIR = fileURLToPath(new URL('../../../gui-patches', import.meta.url));
const ENDPOINT_PLACEHOLDER = '{{LOCAL_ENDPOINT}}';

export interface GuiScriptPatch {
  readonly id: string;
  readonly title: string;
  readonly file: string;
  readonly features: readonly string[];
  readonly edit: {
    readonly find: string;
    readonly replace: string;
  };
}

export interface GuiPackResult {
  readonly pack: Uint8Array;
  readonly applied: readonly GuiScriptPatch[];
}

export function loadGuiPatches(patchesFolder: string = DEFAULT_GUI_PATCHES_DIR): readonly GuiScriptPatch[] {
  const files = collectPatchJsonPaths(patchesFolder).sort();
  return files.map((filePath) => {
    const raw = JSON.parse(readFileSync(filePath, 'utf8')) as GuiScriptPatch;
    if (!raw.id || !raw.file || !raw.edit?.find || typeof raw.edit.replace !== 'string') {
      throw new Error(`${filePath}: invalid GUI patch record`);
    }
    return raw;
  });
}

export function rebuildGuiPack(
  stockPack: Uint8Array,
  endpoint: LocalEndpoint,
  patchesFolder: string = DEFAULT_GUI_PATCHES_DIR,
): GuiPackResult {
  const patches = loadGuiPatches(patchesFolder);
  const archive = readArchive(stockPack);
  const hostPortText = `${endpoint.host}:${endpoint.port}`;

  for (const patch of patches) {
    const current = Buffer.from(getFile(archive, patch.file)).toString('utf8');
    const firstIndex = current.indexOf(patch.edit.find);
    if (firstIndex === -1) {
      throw new Error(`GUI patch ${patch.id}: target snippet not found in ${patch.file}; refusing to write`);
    }
    if (current.indexOf(patch.edit.find, firstIndex + patch.edit.find.length) !== -1) {
      throw new Error(`GUI patch ${patch.id}: target snippet appears more than once in ${patch.file}; refusing to write`);
    }
    const replacement = patch.edit.replace.replaceAll(ENDPOINT_PLACEHOLDER, hostPortText);
    const updated = current.slice(0, firstIndex) + replacement + current.slice(firstIndex + patch.edit.find.length);
    putFile(archive, patch.file, Buffer.from(updated, 'utf8'));
  }

  return {
    pack: writeArchive(archive),
    applied: patches,
  };
}

function collectPatchJsonPaths(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectPatchJsonPaths(full));
    } else if (entry.isFile() && entry.name === 'patch.json') {
      out.push(full);
    }
  }
  return out;
}
