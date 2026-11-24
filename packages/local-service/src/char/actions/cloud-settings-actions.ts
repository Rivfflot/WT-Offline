/**
 * Char actions for `online_storage` / `generalBlk` cloud settings sync (implementation notes;
 * aces.exe 2.61.0.37: `cln_get_meta_blk` 0x4662b3f, `cln_get_general_blk` 0x46677df,
 * `cln_set_general_blk` 0x4666c51, `cln_bulk_set_gblk` 0x4663cfd).
 */
import type { AccountStore } from '../../accounts/account-store.ts';
import {
  buildContainerBlk,
  computeContentHash,
  normalizeContainerBlk,
  parsePbbdBulkUploads,
  unpackCloudBlk,
} from '../../cloud-settings/cloud-settings-codec.ts';
import type { CloudSettingsStore } from '../../cloud-settings/cloud-settings-store.ts';
import { emptyBlock } from '@wto/blk';
import type { CharActionHandler } from '../char-action.ts';
import { withAccount } from './account-context.ts';
import { intParam, stringParam } from './payload-params.ts';

/** `cln_get_meta_blk`: returns schema, compression negotiation, and saved block versions/hashes. */
export function getMetaBlkAction(accounts: AccountStore, cloudSettings: CloudSettingsStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => ({
    kind: 'data',
    blk: cloudSettings.buildMetaBlk(account.userId),
  }));
}

/** `cln_get_general_blk`: returns `ContainerBlk` (`version:i`, `content { ... }`) for `blkType`. */
export function getGeneralBlkAction(accounts: AccountStore, cloudSettings: CloudSettingsStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const payload = context.payload;
    const blkType = context.headerParam('blkType') ?? (payload ? stringParam(payload, 'blkType') : undefined);
    if (!blkType) return { kind: 'error', code: 'BAD_PARAM' };
    const stored = cloudSettings.loadContainer(account.userId, blkType) ?? buildContainerBlk(1, emptyBlock('content'));
    return { kind: 'data', blk: stored };
  });
}

/** `cln_set_general_blk`: stores a single `ContainerBlk` uploaded by the client and answers `!OK`. */
export function setGeneralBlkAction(accounts: AccountStore, cloudSettings: CloudSettingsStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const payload = context.payload;
    const blkType = context.headerParam('type')
      ?? context.headerParam('blkType')
      ?? (payload ? stringParam(payload, 'type') : undefined)
      ?? (payload ? stringParam(payload, 'blkType') : undefined);
    if (!blkType) return { kind: 'error', code: 'BAD_PARAM' };

    const headerVersion = parsePositiveInt(context.headerParam('version'))
      ?? (payload ? intParam(payload, 'version') : undefined)
      ?? 1;
    const compr = context.headerParam('compr');
    const rawBody = context.rawBody ?? new Uint8Array(0);
    const decoded = unpackCloudBlk(rawBody, compr) ?? payload;
    if (!decoded) return { kind: 'error', code: 'BAD_PARAM' };

    const normalized = normalizeContainerBlk(decoded, headerVersion);
    const contentHash = context.headerParam('contentHash')
      ?? (payload ? stringParam(payload, 'contentHash') : undefined)
      ?? computeContentHash(normalized.content);

    const ok = cloudSettings.saveUpload(account.userId, {
      blkType,
      version: normalized.version,
      contentHash,
      container: normalized.container,
    });
    return ok ? { kind: 'done' } : { kind: 'error', code: 'BAD_PARAM' };
  });
}

/** `cln_bulk_set_gblk`: unpacks a `PBBD` batch stream (`store_gblk` / `bigquery` / `logout`) and answers `!OK`. */
export function bulkSetGblkAction(accounts: AccountStore, cloudSettings: CloudSettingsStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const rawBody = context.rawBody ?? new Uint8Array(0);
    if (rawBody.byteLength > 0) {
      const uploads = parsePbbdBulkUploads(rawBody);
      if (uploads.length > 0) {
        cloudSettings.saveBulkUploads(account.userId, uploads);
      }
    }
    return { kind: 'done' };
  });
}

function parsePositiveInt(raw: string | undefined): number | undefined {
  if (!raw || !/^\d+$/.test(raw.trim())) return undefined;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}
