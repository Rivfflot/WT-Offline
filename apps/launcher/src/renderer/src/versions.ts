/**
 * Game versions against the versions with a check record (patches/versions/). There is no
 * per-version selection of patches: every patch locates itself in the game build, so a version
 * without a record is still installed with every patch tried, and the patch check of that copy
 * says which features are available (packages/patcher/src/version-record.ts).
 */

/** Whether this game version has a check record: every patch checked on it and verified in game. */
export function isVerified(version: string | null, supported: readonly string[]): boolean {
  return version !== null && supported.includes(version);
}
