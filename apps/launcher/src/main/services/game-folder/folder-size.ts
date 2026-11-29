import type { FolderSize } from '@shared/schemas/install.ts';
import { planCopy } from '../install/copy-game.ts';
import { hardlinkResource } from '../install/hardlink-files.ts';

/** Estimate the installation size and the bytes eligible for content verification. */
export async function measureFolder(root: string, version?: string | null): Promise<FolderSize> {
  const plan = await planCopy(root);
  const linkableBytes = plan.files.reduce((total, file) =>
    total + (hardlinkResource(version, file.relativePath, file.bytes)?.bytes ?? 0), 0);
  return { bytes: plan.totalBytes, files: plan.files.length, linkableBytes };
}
