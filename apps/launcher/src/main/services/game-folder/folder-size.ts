import { isHardlinkableResource } from '@wto/patcher';
import type { FolderSize } from '@shared/schemas/install.ts';
import { planCopy } from '../install/copy-game.ts';

/** Estimate the installation size and the bytes eligible for space-saving hard links. */
export async function measureFolder(root: string): Promise<FolderSize> {
  const plan = await planCopy(root);
  const linkableBytes = plan.files.reduce((total, file) =>
    total + (isHardlinkableResource(file.relativePath, file.bytes) ? file.bytes : 0), 0);
  return { bytes: plan.totalBytes, files: plan.files.length, linkableBytes };
}
