/**
 * Char actions for `online_storage` / `generalBlk` cloud settings sync (implementation notes;
 * aces.exe 2.61.0.37: `cln_get_meta_blk` 0x4662b3f, `cln_get_general_blk` 0x46677df,
 * `cln_set_general_blk` 0x4666c51, `cln_bulk_set_gblk` 0x4663cfd).
 */
import { emptyBlock } from '@wto/blk';
import type { AccountStore } from '../../accounts/account-store.ts';
import { isSupportedGeneralBlkType, type CloudSettingsStore } from '../../cloud-settings/cloud-settings-store.ts';
import type { CharActionHandler } from '../char-action.ts';
import {
  buildContainerBlk,
  computeContentHash,
  isPbbdStream,
  normalizeContainerBlk,
  parsePbbdBulkUploads,
  unpackCloudBlk,
} from '../pbbd-stream.ts';
import { withAccount } from './account-context.ts';
import { headerOrPayloadInt, headerOrPayloadString } from './payload-params.ts';

/**
 * `cln_get_meta_blk`: returns schema, compression negotiation, and saved block versions/hashes.
 * `GetMetaHandler::handleResponse` (0x46659c0 -> 0x3280a50) parses the raw HTTP body directly
 * with `DataBlock::loadFromStream` without stripping the `'i'` char compression marker.
 */
export function getMetaBlkAction(accounts: AccountStore, cloudSettings: CloudSettingsStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => ({
    kind: 'raw-blk',
    blk: cloudSettings.buildMetaBlk(account.userId),
  }));
}

/**
 * `cln_get_general_blk`: returns `ContainerBlk` (`version:i`, `content { ... }`) for a valid `blkType`.
 * `LoadingHandler::handleResponse` (0x4667930 -> `ContainerBlk::load` 0x466a9e0 -> 0x3280a50)
 * likewise reads bare binary BLK directly from the HTTP response buffer.
 */
export function getGeneralBlkAction(accounts: AccountStore, cloudSettings: CloudSettingsStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const blkType = headerOrPayloadString(context, 'blkType');
    if (!blkType || !isSupportedGeneralBlkType(blkType)) return { kind: 'error', code: 'BAD_PARAM' };
    const stored = cloudSettings.loadContainer(account.userId, blkType) ?? buildContainerBlk(1, emptyBlock('content'));
    return { kind: 'raw-blk', blk: stored };
  });
}

/** `cln_set_general_blk`: stores a single `ContainerBlk` uploaded by the client and answers `!OK`. */
export function setGeneralBlkAction(accounts: AccountStore, cloudSettings: CloudSettingsStore): CharActionHandler {
  return (context) => withAccount(context, accounts, (account) => {
    const blkType = headerOrPayloadString(context, 'type') ?? headerOrPayloadString(context, 'blkType');
    if (!blkType || !isSupportedGeneralBlkType(blkType)) return { kind: 'error', code: 'BAD_PARAM' };

    const rawVer = headerOrPayloadInt(context, 'version');
    const headerVersion = rawVer !== undefined && rawVer > 0 ? rawVer : 1;
    const rawBody = context.rawBody ?? new Uint8Array(0);
    const decoded = unpackCloudBlk(rawBody, context.headerParam('compr')) ?? context.payload;
    if (!decoded) return { kind: 'error', code: 'BAD_PARAM' };

    const normalized = normalizeContainerBlk(decoded, headerVersion);
    const contentHash = headerOrPayloadString(context, 'contentHash') ?? computeContentHash(normalized.content);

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
    if (rawBody.byteLength === 0 || !isPbbdStream(rawBody)) return { kind: 'error', code: 'BAD_PARAM' };
    const uploads = parsePbbdBulkUploads(rawBody);
    if (uploads.length > 0) cloudSettings.saveBulkUploads(account.userId, uploads);
    return { kind: 'done' };
  });
}
