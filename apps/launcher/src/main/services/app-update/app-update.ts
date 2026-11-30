import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { app } from 'electron';
import { compareAppVersions, packSigningPublicKey, PatchPackError, patchPackTuning, verifyEd25519 } from '@wto/patcher';
import { z } from 'zod';
import { AppError } from '@shared/errors.ts';
import {
  AppReleaseVersionSchema, launcherReleaseFiles, LauncherReleaseManifest,
  type AppUpdateCheck, type AppUpdateProgress,
} from '@shared/schemas/app-update.ts';
import { gameProcessRunning } from '../launch/game-process.ts';
import { FeedUnreachableError, listProjectReleases } from '../patch-pack/release-feed.ts';
import { readGithubAsset, requestGithubAsset } from './github-assets.ts';
import { installerDigest, launcherSignaturePayload } from './installer-integrity.ts';

const ReleaseEntry = z.object({
  tag_name: z.string().startsWith('v'),
  draft: z.literal(false),
  prerelease: z.literal(false),
  assets: z.array(z.object({ name: z.string() })),
  body: z.string().nullable().optional(),
});

interface Release {
  readonly version: string;
  readonly notes: string;
  readonly installer: URL;
  readonly manifest: URL;
  readonly signature: URL;
}

interface OfferedUpdate {
  readonly release: Release;
  readonly manifest: LauncherReleaseManifest;
}

class ManifestSignatureError extends Error {}
let offered: OfferedUpdate | null = null;
let updating = false;

export function appUpdatesSupported(): boolean {
  return app.isPackaged && process.platform === 'win32' && process.arch === 'x64';
}

function releaseFromEntry(entry: unknown): Release | null {
  const parsed = ReleaseEntry.safeParse(entry);
  if (!parsed.success) return null;
  const { tag_name: tag, assets, body } = parsed.data;
  const version = AppReleaseVersionSchema.safeParse(tag.slice(1));
  if (!version.success) return null;
  const names = launcherReleaseFiles(version.data);
  const present = new Set(assets.map(({ name }) => name));
  if (!Object.values(names).every((name) => present.has(name))) return null;
  const directory = `https://github.com/${patchPackTuning().repository}/releases/download/${tag}/`;
  return {
    version: version.data,
    notes: body?.trim().slice(0, 1600) ?? '',
    installer: new URL(names.installer, directory),
    manifest: new URL(names.manifest, directory),
    signature: new URL(names.signature, directory),
  };
}

async function exclusively<T>(action: () => Promise<T>): Promise<T> {
  if (!appUpdatesSupported()) throw new AppError('app_update_unavailable');
  if (updating) throw new AppError('app_update_busy');
  updating = true;
  try {
    return await action();
  } finally {
    updating = false;
  }
}

function stagedInstaller(): string {
  return join(app.getPath('userData'), 'launcher-updates', 'installer.exe');
}

async function matchesInstaller(path: string, manifest: LauncherReleaseManifest): Promise<boolean> {
  try {
    const digest = await installerDigest(path, manifest.size);
    return digest.size === manifest.size && digest.sha256 === manifest.sha256;
  } catch {
    return false;
  }
}

function offerResult(offer: OfferedUpdate, ready: boolean): AppUpdateCheck {
  return {
    status: 'available',
    release: { version: offer.manifest.version, size: offer.manifest.size, notes: offer.release.notes },
    ready,
  };
}

function selectedOffer(version: string): OfferedUpdate {
  if (!offered || version !== offered.manifest.version || compareAppVersions(version, app.getVersion()) <= 0) {
    throw new AppError('app_update_unavailable');
  }
  return offered;
}

export function checkAppUpdate(): Promise<AppUpdateCheck> {
  return exclusively(async () => {
    offered = null;
    try {
      const key = packSigningPublicKey();
      if (!key) return { status: 'failed', problem: 'no_signing_key' };
      const candidates = (await listProjectReleases()).map(releaseFromEntry).filter((entry) => entry !== null);
      candidates.sort((a, b) => compareAppVersions(b.version, a.version));
      const latest = candidates[0];
      if (!latest || compareAppVersions(latest.version, app.getVersion()) <= 0) return { status: 'current' };

      const deadline = AbortSignal.timeout(patchPackTuning().requestTimeoutMs);
      const [bytes, signature] = await Promise.all([
        readGithubAsset(latest.manifest, 64 * 1024, deadline),
        readGithubAsset(latest.signature, 1024, deadline),
      ]);
      if (!verifyEd25519(launcherSignaturePayload(bytes), new TextDecoder().decode(signature), key)) {
        throw new ManifestSignatureError('The release manifest signature does not match.');
      }
      const manifest = LauncherReleaseManifest.parse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
      if (manifest.version !== latest.version) throw new Error('The signed manifest version does not match the release tag.');

      offered = { release: latest, manifest };
      return offerResult(offered, await matchesInstaller(stagedInstaller(), manifest));
    } catch (error) {
      console.warn('[app-update] checking the release failed:', error);
      if (error instanceof ManifestSignatureError) return { status: 'failed', problem: 'signature' };
      if (error instanceof FeedUnreachableError || (error instanceof Error && error.name === 'TimeoutError')) {
        return { status: 'failed', problem: 'network' };
      }
      if (error instanceof PatchPackError && error.problem === 'key') return { status: 'failed', problem: 'no_signing_key' };
      return { status: 'failed', problem: 'contents' };
    }
  });
}

export function downloadAppUpdate(
  version: string, report: (progress: AppUpdateProgress) => void,
): Promise<AppUpdateCheck> {
  return exclusively(async () => {
    const offer = selectedOffer(version);
    const { manifest } = offer;
    const target = stagedInstaller();
    if (await matchesInstaller(target, manifest)) return offerResult(offer, true);
    const partial = `${target}.partial`;
    const deadline = AbortSignal.timeout(30 * 60_000);
    let size = 0;
    let reportedAt = 0;
    const hash = createHash('sha256');
    try {
      await mkdir(dirname(target), { recursive: true });
      await unlink(partial).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error;
      });
      const response = await requestGithubAsset(offer.release.installer, deadline);
      const monitor = new Transform({
        transform(chunk: Buffer, _encoding, done) {
          size += chunk.length;
          if (size > manifest.size) {
            done(new Error('The download is larger than the signed installer size.'));
            return;
          }
          hash.update(chunk);
          if (size === manifest.size || Date.now() - reportedAt >= 200) {
            reportedAt = Date.now();
            report({ received: size, total: manifest.size });
          }
          done(null, chunk);
        },
      });
      await pipeline(response, monitor, createWriteStream(partial, { flags: 'wx' }), { signal: deadline });
      if (size !== manifest.size || hash.digest('hex') !== manifest.sha256) {
        throw new Error('The installer download does not match the signed release.');
      }
      await rename(partial, target);
      return offerResult(offer, true);
    } catch (error) {
      console.warn('[app-update] preparing the installer failed:', error);
      throw new AppError('app_update_download_failed');
    } finally {
      await unlink(partial).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') console.warn('[app-update] removing a partial download failed:', error);
      });
    }
  });
}

export function installAppUpdate(version: string, launcherBusy: () => boolean): Promise<void> {
  return exclusively(async () => {
    const offer = selectedOffer(version);
    if (launcherBusy()) throw new AppError('app_update_launcher_busy');
    const path = stagedInstaller();
    if (!await matchesInstaller(path, offer.manifest)) throw new AppError('app_update_installer_invalid');
    const signal = AbortSignal.timeout(5000);
    if (await gameProcessRunning(signal) || launcherBusy()) throw new AppError('app_update_launcher_busy');
    try {
      const installer = spawn(path, [], { cwd: dirname(path), detached: true, stdio: 'ignore', shell: false });
      await once(installer, 'spawn');
      installer.unref();
      app.quit();
    } catch (error) {
      console.warn('[app-update] starting the installer failed:', error);
      throw new AppError('app_update_install_failed');
    }
  });
}
