/** Settings shared by the launcher and adaptation pack release checks. */
import { readFileSync } from 'node:fs';
import { parseJsonc } from '@wto/jsonc';
import { PatchPackError } from './patch-pack-error.ts';

export interface PatchPackTuning {
  /** Default primary HTTPS release source URL. */
  readonly primarySource: string;
  /** Default ordered fallback HTTPS release source URLs. */
  readonly fallbackSources: readonly string[];
  readonly releasePageSize: number;
  readonly maxReleasePages: number;
  readonly maxPackBytes: number;
  readonly maxUnpackedBytes: number;
  readonly requestTimeoutMs: number;
}

const TUNING_FILE = new URL('../../tuning/release-channels.jsonc', import.meta.url);

let cached: PatchPackTuning | null = null;

export function patchPackTuning(): PatchPackTuning {
  if (cached) return cached;
  const value = parseJsonc(readFileSync(TUNING_FILE, 'utf8'));
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw tuningError('the file is not an object');
  const fields = value as Record<string, unknown>;
  const primarySource = releaseSourceUrl(fields['primary_source'], '"primary_source"');
  const rawFallbacks = fields['fallback_sources'];
  if (!Array.isArray(rawFallbacks)) throw tuningError('"fallback_sources" must be an array of HTTPS URLs');
  const fallbackSources = rawFallbacks.map((entry, index) => releaseSourceUrl(entry, `"fallback_sources[${index}]"`));
  const releasePageSize = positiveInteger(fields, 'release_page_size');
  if (releasePageSize > 100) throw tuningError('"release_page_size" must be at most 100');
  cached = {
    primarySource,
    fallbackSources,
    releasePageSize,
    maxReleasePages: positiveInteger(fields, 'max_release_pages'),
    maxPackBytes: positiveInteger(fields, 'max_pack_bytes'),
    maxUnpackedBytes: positiveInteger(fields, 'max_unpacked_bytes'),
    requestTimeoutMs: positiveInteger(fields, 'request_timeout_ms'),
  };
  return cached;
}

function releaseSourceUrl(value: unknown, label: string): string {
  if (typeof value !== 'string') throw tuningError(`${label} must be an HTTPS URL`);
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw tuningError(`${label} must be an HTTPS URL`);
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw tuningError(`${label} must be a clean HTTPS URL without credentials, query, or hash`);
  }
  return value;
}

function positiveInteger(fields: Record<string, unknown>, key: string): number {
  const value = fields[key];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) throw tuningError(`"${key}" must be a positive integer`);
  return value;
}

function tuningError(detail: string): PatchPackError {
  return new PatchPackError('tuning', `tuning/release-channels.jsonc: ${detail}`);
}
