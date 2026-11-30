/**
 * Downloaded adaptation packs, under `<user data>/patch-packs/`:
 *
 *   <version>/      one unpacked pack: a patch set (exe/ gui/ native/ versions/) plus manifest.json
 *   active.json     { "version": "<version>" } of the pack the builds use; without it they use
 *                   the patch set that ships with the launcher
 *
 * A pack is written only after its signature verifies against the public key in
 * packages/patcher/keys/ and every entry passed the checks of readPatchPack; it is unpacked into a
 * staging folder, read back as a whole patch set, and only then renamed into place and made active.
 * Only the active pack is kept.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { app } from 'electron';
import {
  checkPatchSet,
  comparePackVersions,
  formatManifest,
  isPackVersion,
  manifestIncompatibility,
  MANIFEST_FILE,
  packSigningPublicKey,
  parseManifest,
  PatchPackError,
  patchPackTuning,
  readPatchPack,
  verifyPatchPack,
  type PatchPackManifest,
} from '@wto/patcher';
import { writeJsonAtomic } from '../../util/atomic-json.ts';

export interface DownloadedPack {
  readonly root: string;
  readonly manifest: PatchPackManifest;
}

function storeFolder(): string {
  return join(app.getPath('userData'), 'patch-packs');
}

function activeFile(): string {
  return join(storeFolder(), 'active.json');
}

/** The version of a bundled set that carries a manifest (a packaged launcher's), else null. */
export function bundledPatchVersion(bundledRoot: string): string | null {
  const path = join(bundledRoot, MANIFEST_FILE);
  if (!existsSync(path)) return null;
  try {
    return parseManifest(readFileSync(path, 'utf8')).version;
  } catch (error) {
    console.warn('[patch-pack] the bundled manifest is unreadable:', error);
    return null;
  }
}

/**
 * The active downloaded pack, when there is one this launcher can use and it is newer than the
 * bundled patch set. Synchronous, because the resource paths are; it reads two small files.
 */
export function activeDownloadedPack(bundledRoot?: string): DownloadedPack | null {
  try {
    const active = JSON.parse(readFileSync(activeFile(), 'utf8')) as { version?: unknown };
    if (typeof active.version !== 'string' || !isPackVersion(active.version)) return null;
    const root = join(storeFolder(), active.version);
    const manifest = parseManifest(readFileSync(join(root, MANIFEST_FILE), 'utf8'));
    if (manifest.version !== active.version || manifestIncompatibility(manifest, app.getVersion())) return null;
    const bundled = bundledRoot ? bundledPatchVersion(bundledRoot) : null;
    if (bundled && comparePackVersions(manifest.version, bundled) <= 0) return null;
    return { root, manifest };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('[patch-pack] the active pack is unusable:', error);
    return null;
  }
}

/**
 * Verify, unpack and activate a downloaded pack. Throws PatchPackError when the signature, the
 * contents or the size is wrong, or when this launcher cannot use the pack.
 */
export async function installPack(version: string, zip: Uint8Array, signature: string): Promise<DownloadedPack> {
  const publicKey = packSigningPublicKey();
  if (!publicKey) throw new PatchPackError('key', 'this launcher carries no signing key');
  if (!verifyPatchPack(zip, signature, publicKey)) throw new PatchPackError('signature', `the signature of pack ${version} does not match`);
  const contents = readPatchPack(zip, patchPackTuning().maxUnpackedBytes);
  if (contents.manifest.version !== version) {
    throw new PatchPackError('contents', `the release says ${version} but the pack says ${contents.manifest.version}`);
  }
  if (manifestIncompatibility(contents.manifest, app.getVersion())) {
    throw new PatchPackError('contents', `pack ${version} needs offline version ${contents.manifest.minAppVersion} or a newer pack format`);
  }

  const store = storeFolder();
  const staging = join(store, `${version}.partial-${randomBytes(4).toString('hex')}`);
  try {
    for (const file of contents.files) {
      const path = join(staging, ...file.path.split('/'));
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, file.content);
    }
    await writeFile(join(staging, MANIFEST_FILE), formatManifest(contents.manifest), 'utf8');
    checkPatchSet(staging);
    const root = join(store, version);
    await rm(root, { recursive: true, force: true });
    await rename(staging, root);
    await writeJsonAtomic(activeFile(), { version });
    await pruneInactive(version);
    return { root, manifest: contents.manifest };
  } finally {
    await rm(staging, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Go back to the patch set that ships with the launcher; the downloaded packs are removed. */
export async function useBundledPatchSet(): Promise<void> {
  await rm(activeFile(), { force: true });
  await pruneInactive(null);
}

async function pruneInactive(keep: string | null): Promise<void> {
  const entries = await readdir(storeFolder(), { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === keep) continue;
    await rm(join(storeFolder(), entry.name), { recursive: true, force: true }).catch((error: unknown) => {
      console.warn(`[patch-pack] could not remove ${entry.name}:`, error);
    });
  }
}
